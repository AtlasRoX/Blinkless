import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

/**
 * Ellis's hands in first person: bare hands, in the sleeves of a dark wool coat.
 *
 * Both arms come from the left arm of a rigged model (FPS Arms by HuskySkullz,
 * CC BY; see ASSET_CREDITS.md). Its right arm carries non-uniform bone scales,
 * so the right hand is the left one mirrored. Each frame a two-bone IK puts a
 * wrist where the game asks, the palm turns to face the way it should, and the
 * fingers close into a grip.
 *
 * Poses are given in camera space: where the wrist goes, which way the fingers
 * point (before they curl), which way the back of the hand faces, and how far
 * the hand is closed (0 open, 1 a fist round a handle).
 */
export type HandPose = {
  wrist: THREE.Vector3; finger: THREE.Vector3; back: THREE.Vector3; grip: number;
  /** Closed curl per finger joint (base, middle, tip); a fist by default, HOOK for a wire handle. */
  curl?: readonly number[];
  /** How far the thumb closes (defaults to the grip). */
  thumb?: number;
  /** Which way the elbow points, camera space (down and out by default). */
  elbow?: THREE.Vector3;
};
/** Carrying by a wire handle: the base knuckles barely bend, the fingers hook. */
export const HOOK = [.5, 1.5, 1.05] as const;

/** Real-world size of the rig: its hand is about 0.34 units long, a hand is about 19 cm. */
const SCALE = .56;
const UPPER_STRETCH = 1.6;
/** How far, in metres, the body may lean toward something just out of reach. */
const LEAN = .25;
const SHOULDER = { left: new THREE.Vector3(-.21, -.25, .04), right: new THREE.Vector3(.23, -.25, .04) };
/** Where an idle hand waits, out of view. */
const LOWERED = { left: new THREE.Vector3(-.3, -.85, -.05), right: new THREE.Vector3(.3, -.85, -.05) };
const ELBOW = { left: new THREE.Vector3(-.55, -1, .2).normalize(), right: new THREE.Vector3(.55, -1, .2).normalize() };
/** Curl of each finger joint for a closed hand, in radians (base, middle, tip). */
const FIST = [1.05, 1.25, .6];
const OPEN = [.18, .28, .16];
/** Share of a carried lamp's light that reaches the hand above its roof (through the vent, off the room). */
const ROOF_LEAK = .25;

type Arm = {
  holder: THREE.Group;
  root: THREE.Object3D;
  bicep: THREE.Bone; forearm: THREE.Bone; palm: THREE.Bone;
  fingers: THREE.Bone[][];
  thumb: THREE.Bone[]; thumbTip: THREE.Bone;
  index: THREE.Bone; middle: THREE.Bone; pinky: THREE.Bone;
  rest: [THREE.Bone, THREE.Quaternion, THREE.Vector3][];
  upper: number; lower: number;
  /** Damped state, camera space. */
  wrist: THREE.Vector3; finger: THREE.Vector3; back: THREE.Vector3; grip: number;
  curl: readonly number[]; thumbClose: number; elbow: THREE.Vector3;
  side: 'left' | 'right';
};

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3();
const _basis = new THREE.Matrix4(), _basis2 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0), ACROSS = new THREE.Vector3(1, 0, 0), _qt = new THREE.Quaternion();
const key = (name: string) => name.replace(/[^A-Za-z0-9]/g, '');

export async function loadHands(camera: THREE.Camera) {
  let gltf;
  try { gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/hands.glb'); } catch { return null; }
  // Natural skin (the rig's own skin texture, a soft matte finish) and a charcoal
  // wool coat over the sleeve. Each source material keeps its own maps and UVs.
  const dressed = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  // A lamp carried below the hand lights it only round its own roof: above the roof
  // line the hand takes a little of that one light (see `shade`), the rest is blocked.
  const roof = { shadeAt: { value: new THREE.Vector3() }, shadeHeight: { value: 0 }, shadeOn: { value: 0 } };
  let roofLight: THREE.Object3D | null = null;
  const ANCHOR = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
  const shadeRoof = (shader: Parameters<THREE.Material['onBeforeCompile']>[0]) => {
    Object.assign(shader.uniforms, roof);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 shadeAt; uniform float shadeHeight, shadeOn;
float roofShade( vec3 light, vec3 p ) {
  if ( shadeOn < .5 || distance( light, ( viewMatrix * vec4( shadeAt, 1. ) ).xyz ) > .01 ) return 1.;
  float h = dot( p - light, ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz );
  return mix( 1., ${ROOF_LEAK.toFixed(3)}, smoothstep( shadeHeight - .04, shadeHeight + .02, h ) );
}`).replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(ANCHOR, `${ANCHOR}
		directLight.color *= roofShade( pointLight.position, geometryPosition );`));
  };
  const placeRoof = () => { if (roofLight) roof.shadeAt.value.setFromMatrixPosition(roofLight.matrixWorld); };
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isMesh || dressed.has(mesh.material as THREE.Material)) return;
    const source = mesh.material as THREE.MeshStandardMaterial, skin = !!source.map;
    dressed.set(source, new THREE.MeshStandardMaterial({
      name: skin ? 'hands.skin' : 'hands.coat', color: skin ? 0xf4e4d8 : 0x3f4146, roughness: skin ? .6 : .93, metalness: 0,
      map: source.map, normalMap: source.normalMap, aoMap: source.aoMap,
    }));
    dressed.get(source)!.onBeforeCompile = shadeRoof;
  });
  if (!THREE.ShaderChunk.lights_fragment_begin.includes(ANCHOR)) console.warn('hands: point-light chunk changed; the lamp roof will not shade the hand');

  const makeArm = (side: 'left' | 'right'): Arm => {
    const root = cloneSkinned(gltf.scene);
    const holder = new THREE.Group();
    holder.name = `Hand (${side})`;
    holder.scale.set(side === 'right' ? -SCALE : SCALE, SCALE, SCALE);
    holder.add(root);
    camera.add(holder);
    const bones = new Map<string, THREE.Bone>();
    root.traverse((o) => {
      // "Bicep.L_019" arrives as "BicepL_019": drop the export index, keep "BicepL".
      if ((o as THREE.Bone).isBone) bones.set(key(o.name.replace(/_\d+$/, '')), o as THREE.Bone);
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isMesh) {
        mesh.material = dressed.get(mesh.material as THREE.Material) ?? mesh.material;
        mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
        mesh.onBeforeRender = placeRoof;
      }
    });
    const bone = (name: string) => { const b = bones.get(name); if (!b) throw new Error(`hands: no bone ${name}`); return b; };
    // The rig's own right arm stays folded away: its scales would distort a pose.
    bone('BicepR').scale.setScalar(1e-4);
    const fingers = ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => [1, 2, 3].map((j) => bone(`${f}${j}L`)));
    const thumb = [1, 2, 3].map((j) => bone(`Thumb${j}L`)), thumbTip = bone('Thumb3Lend');
    const bicep = bone('BicepL'), forearm = bone('ForearmL'), palm = bone('PalmL');
    // The rig's upper arm is short for its forearm and hand; lengthen it to a
    // real proportion (it is mostly out of view, inside the sleeve).
    forearm.position.multiplyScalar(UPPER_STRETCH);
    const chain = [bicep, forearm, palm, ...fingers.flat(), ...thumb];
    const rest = chain.map((b) => [b, b.quaternion.clone(), b.position.clone()] as [THREE.Bone, THREE.Quaternion, THREE.Vector3]);
    root.updateWorldMatrix(true, true);
    const rigPos = (o: THREE.Object3D, out: THREE.Vector3) => out.setFromMatrixPosition(o.matrixWorld).applyMatrix4(_inv.copy(root.matrixWorld).invert());
    const upper = rigPos(bicep, _a).distanceTo(rigPos(forearm, _b));
    const lower = rigPos(forearm, _a).distanceTo(rigPos(palm, _b));
    return {
      holder, root, bicep, forearm, palm, fingers, thumb, thumbTip, index: fingers[0][0], middle: fingers[1][0], pinky: fingers[3][0], rest, upper, lower,
      wrist: LOWERED[side].clone(), finger: new THREE.Vector3(0, -.3, -1).normalize(), back: new THREE.Vector3(0, 1, 0), grip: .2, curl: FIST, thumbClose: .2, elbow: ELBOW[side].clone(), side,
    };
  };
  const arms = { left: makeArm('left'), right: makeArm('right') };

  // ---- rig-space helpers: rig space is the clone root's own frame, free of the mirror ----
  let rigInv = _inv;
  const rigPos = (o: THREE.Object3D, out: THREE.Vector3) => out.setFromMatrixPosition(o.matrixWorld).applyMatrix4(rigInv);
  const rigQuat = (o: THREE.Object3D, out: THREE.Quaternion) => { _m.multiplyMatrices(rigInv, o.matrixWorld).decompose(_d, out, _s); return out; };
  /** Rotate a bone by q, expressed in rig space. */
  const rotate = (bone: THREE.Bone, q: THREE.Quaternion) => {
    const parent = rigQuat(bone.parent!, _qa);
    bone.quaternion.premultiply(parent).premultiply(q).premultiply(_qb.copy(parent).invert());
    bone.updateMatrixWorld(true);
  };
  /** Turn `bone` so that `child` lies toward `target` (all rig space). */
  const aim = (bone: THREE.Bone, child: THREE.Object3D, target: THREE.Vector3) => {
    const origin = rigPos(bone, new THREE.Vector3());
    const from = rigPos(child, new THREE.Vector3()).sub(origin).normalize();
    const to = target.clone().sub(origin).normalize();
    rotate(bone, _q.setFromUnitVectors(from, to));
  };
  /** Turn `bone` part of the way (`amount`, 0 to 1) toward pointing `child` at `target`. */
  const turn = (bone: THREE.Bone, child: THREE.Object3D, target: THREE.Vector3, amount: number) => {
    const origin = rigPos(bone, new THREE.Vector3());
    const from = rigPos(child, new THREE.Vector3()).sub(origin).normalize();
    rotate(bone, _qt.identity().slerp(_q.setFromUnitVectors(from, target.clone().sub(origin).normalize()), amount));
  };
  /** Orthonormal basis (finger, back, side) as a rotation matrix. */
  const basis = (finger: THREE.Vector3, back: THREE.Vector3, out: THREE.Matrix4) => {
    const x = finger.clone().normalize(), y = back.clone().sub(x.clone().multiplyScalar(back.dot(x))).normalize(), z = x.clone().cross(y);
    return out.makeBasis(x, y, z);
  };

  function pose(arm: Arm, camera: THREE.Camera) {
    for (const [bone, q, p] of arm.rest) { bone.quaternion.copy(q); bone.position.copy(p); }
    arm.root.updateWorldMatrix(true, true);
    rigInv = _inv.copy(arm.root.matrixWorld).invert();
    const toRig = (v: THREE.Vector3) => camera.localToWorld(v.clone()).applyMatrix4(rigInv);
    const dirToRig = (v: THREE.Vector3) => v.clone().transformDirection(camera.matrixWorld).transformDirection(rigInv);
    const shoulder = toRig(SHOULDER[arm.side]), wrist = toRig(arm.wrist);
    // Out of reach, the body leans in: the shoulder follows the hand a little way.
    const reach = arm.upper + arm.lower - 1e-3, far = wrist.distanceTo(shoulder) - reach;
    if (far > 0) shoulder.addScaledVector(wrist.clone().sub(shoulder).normalize(), Math.min(far, LEAN / SCALE));
    arm.bicep.position.copy(arm.bicep.parent!.worldToLocal(arm.root.localToWorld(shoulder.clone())));
    arm.bicep.updateMatrixWorld(true);
    // Two-bone IK, the elbow toward the pose's hint (down and out unless asked).
    const L1 = arm.upper, L2 = arm.lower, toward = wrist.clone().sub(shoulder);
    const d = THREE.MathUtils.clamp(toward.length(), Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3), dir = toward.normalize();
    const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    const pole = dirToRig(arm.elbow), bend = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const elbow = shoulder.clone().addScaledVector(dir, along).addScaledVector(bend, out);
    aim(arm.bicep, arm.forearm, elbow);
    aim(arm.forearm, arm.palm, shoulder.clone().addScaledVector(dir, d));
    // The palm: fingers one way, back of the hand another.
    const p = rigPos(arm.palm, _a.clone()), finger = rigPos(arm.middle, _b.clone()).sub(p);
    const across = rigPos(arm.pinky, _c.clone()).sub(rigPos(arm.index, _d.clone()));
    const back = finger.clone().cross(across);
    const now = basis(finger, back, _basis), want = basis(dirToRig(arm.finger), dirToRig(arm.back), _basis2);
    rotate(arm.palm, _q.setFromRotationMatrix(want.multiply(now.transpose())));
    // Fingers close about the knuckle line; positive turns them toward the palm.
    const knuckles = rigPos(arm.pinky, _c.clone()).sub(rigPos(arm.index, _d.clone())).normalize();
    arm.fingers.forEach((joints, f) => joints.forEach((joint, j) => {
      const closed = THREE.MathUtils.lerp(OPEN[j], arm.curl[j], arm.grip) * (1 + f * .04);
      rotate(joint, _q.setFromAxisAngle(knuckles, closed));
    }));
    // The thumb closes onto the fingers: its first bone swings in front of the palm and
    // its tip comes to rest just outside the middle bones of the first two fingers, the
    // joint between bulging away from the fist (a two-bone reach, as for the arm).
    const close = arm.thumbClose;
    if (close > 1e-3) {
      const at = (o: THREE.Object3D) => rigPos(o, new THREE.Vector3());
      const fingerAxis = at(arm.middle).sub(at(arm.palm)).normalize(), palmward = knuckles.clone().cross(fingerAxis).normalize();
      const [t0, t1, t2] = arm.thumb, base = at(t0);
      const L0 = base.distanceTo(at(t1)), L1 = at(t1).distanceTo(at(t2)), L2 = at(t2).distanceTo(at(arm.thumbTip));
      const width = at(arm.fingers[0][0]).distanceTo(at(arm.fingers[1][0]));
      const onto = new THREE.Vector3();
      for (const f of [0, 1]) onto.add(at(arm.fingers[f][1])).add(at(arm.fingers[f][2]));
      onto.multiplyScalar(.25).addScaledVector(fingerAxis.clone().add(palmward).normalize(), width);
      const knuckle = base.clone().addScaledVector(new THREE.Vector3().addScaledVector(fingerAxis, .7).addScaledVector(knuckles, -.15).addScaledVector(palmward, .7).normalize(), L0);
      const toward = onto.clone().sub(knuckle), d = THREE.MathUtils.clamp(toward.length(), Math.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4), dir = toward.normalize();
      const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      const bulge = new THREE.Vector3().addScaledVector(fingerAxis, .4).addScaledVector(knuckles, -.6).addScaledVector(palmward, .5);
      bulge.sub(dir.clone().multiplyScalar(bulge.dot(dir))).normalize();
      const joint = knuckle.clone().addScaledVector(dir, along).addScaledVector(bulge, out);
      turn(t0, t1, knuckle, close); turn(t1, t2, joint, close); turn(t2, arm.thumbTip, knuckle.clone().addScaledVector(dir, d), close);
    }
  }

  const targets: { left: HandPose | null; right: HandPose | null } = { left: null, right: null };
  return {
    arms,
    /** World position of the hollow inside the curled fingers: where a held handle runs. */
    gripPoint(side: 'left' | 'right', out = new THREE.Vector3()) {
      const arm = arms[side], p = new THREE.Vector3();
      out.set(0, 0, 0);
      for (const joints of arm.fingers) out.add(joints[1].getWorldPosition(p)).add(joints[2].getWorldPosition(p));
      return out.multiplyScalar(1 / 8).lerp(arm.palm.getWorldPosition(p), .22);
    },
    /** World direction of the knuckle line, index to little finger: a held handle lies along it. */
    gripAxis(side: 'left' | 'right', out = new THREE.Vector3()) {
      const arm = arms[side];
      return out.copy(arm.pinky.getWorldPosition(new THREE.Vector3())).sub(arm.index.getWorldPosition(new THREE.Vector3())).normalize();
    },
    /**
     * Hang `object` plumb from a closed hand: its handle, which runs along its local X
     * axis `top` metres above its origin (before scaling), lies through the curled
     * fingers along the knuckles. `swing` tips it about the handle, in radians.
     * The object must sit directly in the scene.
     */
    hang(side: 'left' | 'right', object: THREE.Object3D, top: number, scale: number, swing = 0) {
      const at = this.gripPoint(side, _a), axis = this.gripAxis(side, _b);
      object.quaternion.setFromAxisAngle(UP, Math.atan2(-axis.z, axis.x)).multiply(_q.setFromAxisAngle(ACROSS, swing));
      object.scale.setScalar(scale);
      object.position.copy(at).sub(_c.set(0, top * scale, 0).applyQuaternion(object.quaternion));
      object.updateMatrixWorld(true);
    },
    /**
     * The carried lamp's light, and the height of its roof above it in metres: parts
     * of the hands above that line are shaded from it. Null lifts the shade.
     */
    shade(light: THREE.Object3D | null, height = 0) { roofLight = light; roof.shadeOn.value = light ? 1 : 0; roof.shadeHeight.value = height; },
    /** Put both hands away at once (cinematics and endings). */
    hide() { for (const side of ['left', 'right'] as const) { targets[side] = null; arms[side].wrist.copy(LOWERED[side]); arms[side].holder.visible = false; } },
    /** Ask for a pose; null lowers the hand out of view. */
    set(side: 'left' | 'right', pose: HandPose | null) { targets[side] = pose; },
    update(dt: number) {
      for (const side of ['left', 'right'] as const) {
        const arm = arms[side], target = targets[side];
        const k = 1 - Math.exp(-dt * (target ? 11 : 7));
        arm.wrist.lerp(target ? target.wrist : LOWERED[side], k);
        if (!target) arm.elbow.lerp(ELBOW[side], k).normalize();
        if (target) {
          arm.finger.lerp(target.finger, k).normalize(); arm.back.lerp(target.back, k).normalize(); arm.grip += (target.grip - arm.grip) * k;
          arm.curl = target.curl ?? FIST; arm.thumbClose += ((target.thumb ?? target.grip) - arm.thumbClose) * k;
          arm.elbow.lerp(target.elbow ?? ELBOW[side], k).normalize();
        }
        arm.holder.visible = !!target || arm.wrist.distanceTo(LOWERED[side]) > .05;
        if (arm.holder.visible) pose(arm, camera);
      }
    },
  };
}

export type Hands = NonNullable<Awaited<ReturnType<typeof loadHands>>>;
