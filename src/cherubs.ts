import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { isObserved } from './visibility';
import type { ObservationLighting } from './illumination';
import { canStand, obstacles, sightBlockers, type Obstacle } from './world';
import { weather } from './cinematic';
import type { Soundscape } from './audio';

/**
 * Stone cherubs: small statues that move only while nobody is looking.
 *
 * Each look-away earns a cherub one move: it turns to face the player,
 * sometimes changes pose, and one standing on the floor may creep a little
 * closer on a short leash from where it began. They are not lethal; they make
 * the chapel feel watched.
 *
 * The two poses are photogrammetry scans (CC BY, credited in ASSET_CREDITS.md
 * and the game's credits): a mourning cherub asleep on its folded arms, and
 * Falconet's seated Cupid with a finger to his lips. A cherub that changes pose
 * while unseen has stopped mourning and is asking for silence.
 */

export const CHERUB_POSES = ['mourning', 'silence'] as const;
type Pose = (typeof CHERUB_POSES)[number];

type Placement = {
  x: number; y: number; z: number;
  /** Initial facing as a world point the cherub looks toward. */
  look: [number, number];
  pose: Pose;
  scale?: number;
  /** Lying on its back (fixed pose). */
  lying?: boolean;
  /** Elevated cherubs change pose but never creep. */
  elevated?: boolean;
};

const PLACEMENTS: Placement[] = [
  // Wall tombs: mourners on the lids.
  { x: -7.32, y: 1.99, z: -9, look: [0, -9], pose: 'mourning', scale: .72, elevated: true },
  { x: 7.32, y: 1.99, z: 3, look: [0, 3], pose: 'mourning', scale: .72, elevated: true },
  { x: -7.32, y: 1.99, z: 13, look: [0, 12], pose: 'silence', scale: .7, elevated: true },
  { x: 7.32, y: 1.99, z: 13, look: [0, 12], pose: 'mourning', scale: .72, elevated: true },
  // Window sills.
  { x: -7.3, y: 2.05, z: -1, look: [0, -1], pose: 'mourning', scale: .58, elevated: true },
  { x: 7.3, y: 2.05, z: 11, look: [0, 11], pose: 'silence', scale: .56, elevated: true },
  // Sanctuary: mourners on the altar footpace, one already down on the steps,
  // and a heap of fallen cherubs before the rail.
  { x: -1.85, y: .47, z: -13.75, look: [0, -9], pose: 'mourning', elevated: true },
  { x: 1.85, y: .47, z: -13.75, look: [0, -9], pose: 'silence', elevated: true },
  { x: -.75, y: .155, z: -12.3, look: [0, -8], pose: 'silence' },
  { x: 3.75, y: 0, z: -10.85, look: [0, -9], pose: 'silence', lying: true },
  { x: 4.15, y: 0, z: -11.15, look: [1, -8], pose: 'mourning' },
  { x: 3.55, y: 0, z: -10.0, look: [0, -7], pose: 'silence' },
  // Nave: at a column foot and in the side aisle.
  { x: -4.05, y: 0, z: 3.0, look: [0, 5], pose: 'mourning' },
  { x: 5.85, y: 0, z: -7.6, look: [3, -3], pose: 'mourning', lying: true },
  // Entrance: either side of the gate.
  { x: -2.35, y: 0, z: 14.85, look: [-1, 8], pose: 'mourning' },
  { x: 2.35, y: 0, z: 14.85, look: [1, 8], pose: 'silence' },
  // Side rooms.
  { x: -10.2, y: 0, z: 7.6, look: [-8, 7], pose: 'silence' },
  { x: -10.3, y: 2.84, z: 4.12, look: [-10, 8], pose: 'mourning', scale: .6, elevated: true },
  { x: 9.7, y: 0, z: -5.0, look: [7.5, -7], pose: 'mourning' },
];

const LEASH = 3;          // metres a floor cherub may wander from its starting place
const CREEP = .55;        // chance that an unseen move also brings it closer
const STEP = [.3, .55];   // metres per unseen move
const WAKE_RANGE = 15;    // cherubs farther than this stay still

type Cherub = {
  mesh: THREE.Mesh;
  place: Placement;
  /** Where it stood when the night began. */
  origin: Placement;
  pose: Pose;
  yaw: number;
  home: THREE.Vector2;
  obstacle?: Obstacle;
  unseen: number;
  delay: number;
  acted: boolean;
  observed: boolean;
};

/** Beyond this many metres a cherub's scan is drawn at a quarter of its triangles. */
const LOD_DISTANCE = 6;

const yawToward = (fromX: number, fromZ: number, x: number, z: number) => Math.atan2(-(z - fromZ), x - fromX);

export async function loadCherubs(scene: THREE.Scene) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Plain weathered stone for the nineteenth plinth.
  const material = new THREE.MeshStandardMaterial({ name: 'cherub.stone', color: 0xa29d8f, roughness: .88 });
  weather(material, { grime: .34, dampHeight: .5, moss: .65 });
  const geometries = {} as Record<Pose, THREE.BufferGeometry>;
  /** A quarter of the triangles, for cherubs more than a few metres away (same bounds). */
  const distant = {} as Record<Pose, THREE.BufferGeometry>;
  await MeshoptSimplifier.ready;
  const materials = {} as Record<Pose, THREE.MeshStandardMaterial>;
  // Quantized glTF attributes cannot hold transformed values; widen them first.
  const widen = (g: THREE.BufferGeometry) => {
    for (const [name, a] of Object.entries(g.attributes)) {
      if (a.array instanceof Float32Array && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
      const out = new Float32Array(a.count * a.itemSize), get = [a.getX, a.getY, a.getZ, a.getW];
      for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = get[k].call(a, i);
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    return g;
  };
  await Promise.all(CHERUB_POSES.map(async (pose) => {
    const gltf = await loader.loadAsync(`/assets/cherub-${pose}.glb`);
    gltf.scene.updateMatrixWorld(true);
    const parts: THREE.BufferGeometry[] = [];
    let source: THREE.MeshStandardMaterial | undefined;
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      source ??= m.material as THREE.MeshStandardMaterial;
      const g = widen(m.geometry.clone()).applyMatrix4(m.matrixWorld);
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'tangent'].includes(name)) g.deleteAttribute(name);
      parts.push(g);
    });
    const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts)!;
    merged.computeBoundingBox();
    geometries[pose] = merged;
    if (merged.index) {
      const index = new Uint32Array(merged.index.array), positions = merged.attributes.position.array as Float32Array;
      const [lod] = MeshoptSimplifier.simplify(index, positions, 3, Math.floor(index.length * .25 / 3) * 3, .02, []);
      const low = merged.clone(); low.setIndex(new THREE.BufferAttribute(lod, 1)); low.boundingBox = merged.boundingBox!.clone();
      distant[pose] = low;
    } else distant[pose] = merged;
    // Keep the scan's own maps (the mourner's colour map is a cavity map made
    // from its baked occlusion by scripts/fit-scan.mjs); tint toward the
    // chapel's limestone and let the shared weathering add grime, damp and
    // moss in the hollows.
    const stone = new THREE.MeshStandardMaterial({
      name: `cherub.${pose}`, color: pose === 'mourning' ? 0xb3ad9f : 0xb8b1a2, roughness: .8,
      map: source?.map ?? null, normalMap: source?.normalMap ?? null, aoMap: source?.aoMap ?? null,
    });
    materials[pose] = weather(stone, { grime: .34, dampHeight: .5, moss: .65 });
  }));

  const rng = (() => { let s = 4111; return () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296; })();
  const cherubs: Cherub[] = PLACEMENTS.map((place) => {
    const mesh = new THREE.Mesh(geometries[place.pose], materials[place.pose]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = `Cherub (${place.pose})`;
    scene.add(mesh);
    const yaw = yawToward(place.x, place.z, ...place.look);
    const c: Cherub = { mesh, place, origin: place, pose: place.pose, yaw, home: new THREE.Vector2(place.x, place.z), unseen: 0, delay: .4 + rng() * 1.2, acted: false, observed: true };
    if (!place.elevated) {
      c.obstacle = { x: place.x, z: place.z, w: place.lying ? .7 : .48, d: place.lying ? .7 : .48, h: .7 };
      obstacles.push(c.obstacle);
    }
    pose(c, place.pose, place.x, place.z, yaw);
    return c;
  });

  function pose(c: Cherub, p: Pose, x: number, z: number, yaw: number) {
    const s = c.place.scale ?? 1;
    c.pose = p;
    c.yaw = yaw;
    c.mesh.geometry = geometries[p];
    c.mesh.material = materials[p];
    c.mesh.scale.setScalar(s);
    if (c.place.lying) {
      // On its back, head toward its look direction, face to the vault.
      c.mesh.rotation.set(0, yaw + Math.PI, Math.PI / 2, 'YXZ');
    } else c.mesh.rotation.set(0, yaw, 0);
    c.mesh.position.set(x, 0, z);
    c.mesh.updateMatrixWorld();
    const box = new THREE.Box3().setFromObject(c.mesh);
    c.mesh.position.y = c.place.y - box.min.y + (c.place.lying ? -.04 : 0);
    c.mesh.updateMatrixWorld();
    if (c.obstacle) { c.obstacle.x = x; c.obstacle.z = z; }
  }

  function boundsOf(c: Cherub) {
    return new THREE.Box3().setFromObject(c.mesh);
  }

  // The nineteenth plinth: built for the ending, hidden until then.
  const nineteenth = new THREE.Group();
  nineteenth.visible = false;
  scene.add(nineteenth);
  {
    // Same weathered stone as the statues; a moulded base and cap; the name cut in.
    const block = (w: number, h: number, d: number, y: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.y = y; m.castShadow = m.receiveShadow = true; nineteenth.add(m); return m;
    };
    block(0.5, 0.06, 0.5, 0.03); block(0.46, 0.035, 0.46, 0.0775); block(0.4, 0.36, 0.4, 0.275); block(0.46, 0.035, 0.46, 0.4725); block(0.5, 0.05, 0.5, 0.515);
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 320;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#8f8b7e'; g.fillRect(0, 0, 512, 320);
    for (let i = 0; i < 9000; i++) { const v = Math.random(); g.fillStyle = v > 0.5 ? `rgba(255,250,235,${v * 0.05})` : `rgba(30,28,22,${v * 0.12})`; g.fillRect(Math.random() * 512, Math.random() * 320, 1 + Math.random() * 3, 1 + Math.random() * 3); }
    const cut = (text: string, size: number, y: number) => {
      g.font = `600 ${size}px "Cormorant Garamond", Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,248,230,.35)'; g.fillText(text, 257.5, y + 2);   // lit lower edge of the cut
      g.fillStyle = 'rgba(22,20,16,.9)'; g.fillText(text, 256, y);           // the shadowed groove
    };
    cut('ELLIS HALE', 66, 128); cut('MMXXVI', 34, 204);
    g.fillStyle = 'rgba(40,52,30,.35)'; for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(Math.random() * 512, 300 + Math.random() * 20, 4 + Math.random() * 16, 0, 7); g.fill(); } // moss at the foot
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.93 }));
    plate.position.set(0, 0.275, 0.2012); nineteenth.add(plate);
    const statue = new THREE.Mesh(geometries.mourning, materials.mourning);
    statue.position.y = 0.54 - geometries.mourning.boundingBox!.min.y * 0.8; statue.scale.setScalar(0.8); statue.rotation.y = -Math.PI / 2;
    statue.castShadow = true; nineteenth.add(statue);
  }

  return {
    cherubs,
    /**
     * While nobody is watching, move one far cherub to a new place. Used to
     * break the count in the archive (Rule VIII). Returns false if none could go.
     */
    relocate(target: Placement, player: THREE.Vector3) {
      const free = cherubs.filter((c) => !c.observed && !c.place.elevated && !c.place.lying && c.mesh.position.distanceTo(player) > 9);
      if (!free.length) return false;
      const c = free[free.length - 1];
      c.place = { ...c.place, ...target };
      c.home.set(target.x, target.z);
      pose(c, target.pose, target.x, target.z, yawToward(target.x, target.z, ...target.look));
      return true;
    },
    /** Show the nineteenth cherub, its plinth cut with a name, facing out. */
    showNineteenth(x: number, z: number, facing: number) {
      nineteenth.position.set(x, 0, z); nineteenth.rotation.y = facing; nineteenth.visible = true;
    },
    /**
     * Turn every standing cherub toward one point (the Strepitus: all of them
     * face the sanctuary at once). Call only while nobody can see them.
     */
    faceAll(x: number, z: number) {
      for (const c of cherubs) {
        if (c.place.lying) continue;
        pose(c, c.pose, c.mesh.position.x, c.mesh.position.z, yawToward(c.mesh.position.x, c.mesh.position.z, x, z));
        c.acted = true; c.unseen = 0;
      }
    },
    /** While frozen they keep their places, seen or unseen (the light has come back). */
    frozen: false,
    reset() {
      this.frozen = false;
      nineteenth.visible = false;
      for (const c of cherubs) {
        c.place = c.origin; c.home.set(c.origin.x, c.origin.z);
        pose(c, c.place.pose, c.place.x, c.place.z, yawToward(c.place.x, c.place.z, ...c.place.look));
        c.unseen = 0; c.acted = false; c.observed = true;
      }
    },
    /** Far cherubs draw their simplified scan; near ones (and any that may be inspected) the full one. */
    detail(camera: THREE.Camera) {
      for (const c of cherubs) {
        const far = c.mesh.position.distanceToSquared(camera.position) > LOD_DISTANCE * LOD_DISTANCE;
        const want = far ? distant[c.pose] : geometries[c.pose];
        if (c.mesh.geometry !== want) c.mesh.geometry = want;
      }
    },
    /** Returns true when any cherub moved this frame (shadows need a refresh). */
    update(dt: number, camera: THREE.PerspectiveCamera, eyesClosed: boolean, player: THREE.Vector3, lighting: ObservationLighting, sound?: Soundscape) {
      let moved = false;
      if (this.frozen) return false;
      for (const c of cherubs) {
        const px = c.mesh.position.x, pz = c.mesh.position.z;
        const dist = Math.hypot(player.x - px, player.z - pz);
        if (dist > WAKE_RANGE) { c.observed = false; continue; }
        c.observed = isObserved(camera, boundsOf(c), eyesClosed, sightBlockers, lighting);
        if (c.observed) { c.unseen = 0; c.acted = false; continue; }
        c.unseen += dt;
        if (c.acted || c.unseen < c.delay || dist < 1.1) continue;

        // One move per look-away.
        c.acted = true;
        c.delay = .35 + rng() * 1.4;
        let x = px, z = pz;
        let next = c.pose;
        if (!c.place.lying && rng() < .35) {
          const choices = CHERUB_POSES.filter((p) => p !== c.pose);
          next = choices[Math.floor(rng() * choices.length)];
        }
        if (!c.place.elevated && !c.place.lying && dist > 1.8 && rng() < CREEP) {
          const step = STEP[0] + rng() * (STEP[1] - STEP[0]);
          const dx = (player.x - px) / dist, dz = (player.z - pz) / dist;
          const nx = px + dx * step, nz = pz + dz * step;
          const own = c.obstacle!;
          const saved = { x: own.x, z: own.z };
          own.x = own.z = 1e6; // ignore itself while testing the step
          if (Math.hypot(nx - c.home.x, nz - c.home.y) <= LEASH && canStand(nx, nz, .26)) { x = nx; z = nz; }
          own.x = saved.x; own.z = saved.z;
        }
        const yaw = yawToward(x, z, player.x, player.z) + (rng() - .5) * .25;
        pose(c, next, x, z, c.place.lying ? c.yaw : yaw);
        sound?.clip(rng() < .5 ? 'stone-shift-a' : 'stone-shift-b', .28, x, z, 1.35 + rng() * .25);
        moved = true;
      }
      return moved;
    },
  };
}

export type Cherubs = Awaited<ReturnType<typeof loadCherubs>>;
