import * as THREE from 'three';
import { pathfind, type Point } from './navigation';
import { floorAt, placeName } from './levels';
import { guideStation } from './guide';
import type { Beat } from './story';
import type { Station } from './world';
import type { SightLight } from './illumination';

/**
 * Finding the way, in three layers:
 *  - the candle compass: a small flame beside the objective leans toward the goal
 *    and burns brighter while Ellis faces it;
 *  - remembering (hold Q): Ellis shuts their eyes to remember the way, and it glows
 *    behind the lids: an ember at the goal, the path to it, the place and the steps.
 *    Shut eyes are shut eyes: everything that moves unwatched moves;
 *  - Grandad's footprints: after remembering, damp prints glow faintly on the floor
 *    along the way for a while.
 * None of it ever shows where a statue is.
 */

/** Longest the eyes stay shut remembering, then they open by themselves (seconds). */
export const RECALL_MAX = 4;
/** Rest after remembering before Ellis can do it again (seconds). */
export const RECALL_REST = 1.5;
/** How long the footprints stay after remembering (seconds). */
export const TRAIL_SECONDS = 15;
const PRINTS = 22, STRIDE = .62, REACH = 12;

/** Where the way leads: the light guide's goal, and in Chapter I the note in his hand. */
export function wayStation(beat: Beat, hasKey: boolean, oil: boolean): Station['id'] | null {
  if (beat === 'arrival' || beat === 'approach') return 'note';
  return guideStation(beat, hasKey, oil);
}

export type Print = { x: number; z: number; yaw: number; side: number };

/** Footprints every `stride` metres along a path from `from`, up to `reach` metres. */
export function stepsAlong(path: readonly Point[], from: Point, stride = STRIDE, reach = REACH): Print[] {
  const points = [from, ...path], prints: Print[] = [];
  let walked = 0, next = stride * .5, side = 1;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    while (next <= walked + length && next <= reach) {
      const t = (next - walked) / length;
      prints.push({ x: a.x + dx * t, z: a.z + dz * t, yaw: Math.atan2(-dx, -dz), side });
      side = -side; next += stride;
    }
    walked += length;
    if (next > reach) break;
  }
  return prints;
}

/** Length of a path from `from`, in metres. */
export function pathLength(path: readonly Point[], from: Point) {
  let total = 0, a = from;
  for (const b of path) { total += Math.hypot(b.x - a.x, b.z - a.z); a = b; }
  return total;
}

/** A damp bare footprint, drawn once: sole and heel, soft edged. */
function printTexture() {
  const w = 32, h = 64, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.filter = 'blur(2px)';
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(16, 22, 9, 15, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(16, 50, 7, 9, 0, 0, Math.PI * 2); g.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const MEMORY_HTML = `<svg class="memory-path" aria-hidden="true"><polyline/></svg><div class="memory-ember"><i></i></div>
<div class="memory-text"><span class="memory-place"></span><span class="memory-steps"></span><p class="memory-objective"></p></div>`;

export function makeWayfinding(scene: THREE.Scene) {
  // ---- Footprints: one instanced mesh, additive, lit by nothing; brightness per print in its colour.
  const geometry = new THREE.PlaneGeometry(.12, .25).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map: printTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.InstancedMesh(geometry, material, PRINTS);
  mesh.name = 'Wayfinding prints';
  mesh.frustumCulled = false;
  const black = new THREE.Color(0), warm = new THREE.Color(0xff9a52), tint = new THREE.Color();
  const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < PRINTS; i++) { mesh.setMatrixAt(i, matrix.identity()); mesh.setColorAt(i, black); }
  // Always in the scene so its shader compiles with the rest; dark until needed.
  scene.add(mesh);

  // ---- The memory, drawn over the shut lids.
  const memory = document.createElement('div');
  memory.id = 'memory'; memory.className = 'memory'; memory.innerHTML = MEMORY_HTML;
  document.body.appendChild(memory);
  const line = memory.querySelector('polyline')!, ember = memory.querySelector<HTMLElement>('.memory-ember')!;
  const placeEl = memory.querySelector('.memory-place')!, stepsEl = memory.querySelector('.memory-steps')!, objectiveEl = memory.querySelector('.memory-objective')!;
  const flame = document.getElementById('way-flame');

  let prints: Print[] = [], path: Point[] = [], trail = 0, trailTime = 0, trailClock = 0, replan = 0, clock = 0, wasShowing = false;
  const sights: SightLight[] = [];
  const projected = new THREE.Vector3(), forward = new THREE.Vector3();

  function plan(eye: THREE.Vector3, goal: THREE.Vector3) {
    const from = { x: eye.x, z: eye.z };
    path = pathfind(from, { x: goal.x, z: goal.z });
    prints = stepsAlong(path, from);
  }

  function drawPrints() {
    sights.length = 0;
    for (let i = 0; i < PRINTS; i++) {
      const p = prints[i];
      // The glow runs out from Ellis along the way, then holds; the far prints are fainter.
      const wave = THREE.MathUtils.clamp(trailClock * 9 - i, 0, 1);
      const b = p ? trail * wave * (1 - i / PRINTS * .55) * (.8 + .2 * Math.sin(clock * 2.3 + i * .7)) : 0;
      if (!p || b < .01) { mesh.setColorAt(i, black); continue; }
      const sx = Math.cos(p.yaw) * p.side * .08, sz = -Math.sin(p.yaw) * p.side * .08;
      place.set(p.x + sx, floorAt(p.x, p.z) + .012, p.z + sz);
      turn.setFromAxisAngle(up, p.yaw);
      mesh.setMatrixAt(i, matrix.compose(place, turn, one));
      mesh.setColorAt(i, tint.copy(warm).multiplyScalar(b * .55));
      // A print glows: count it as a small light, so a statue standing on the way is seen.
      sights.push({ position: place.clone(), range: .35 });
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function drawMemory(camera: THREE.PerspectiveCamera, goal: THREE.Vector3 | null, objective: string) {
    const w = innerWidth, h = innerHeight;
    objectiveEl.textContent = objective;
    if (!goal) { ember.style.opacity = '0'; line.setAttribute('points', ''); placeEl.textContent = ''; stepsEl.textContent = ''; return; }
    placeEl.textContent = placeName(goal.x, goal.z);
    const steps = Math.max(1, Math.round(pathLength(path, { x: camera.position.x, z: camera.position.z }) / .75));
    stepsEl.textContent = path.length ? `about ${steps} step${steps === 1 ? '' : 's'}` : '';
    // The path, as far as it lies in front of the eyes.
    const pts: string[] = [];
    for (const p of path) {
      // Only the part of the way in front of the eyes: skip the steps underfoot, stop where it turns behind.
      projected.set(p.x, floorAt(p.x, p.z) + .05, p.z).applyMatrix4(camera.matrixWorldInverse);
      if (projected.z > -.4) { if (pts.length) break; continue; }
      projected.applyMatrix4(camera.projectionMatrix);
      pts.push(`${((projected.x + 1) / 2 * w).toFixed(1)},${((1 - projected.y) / 2 * h).toFixed(1)}`);
    }
    line.setAttribute('points', pts.join(' '));
    // The goal: an ember where it lies, or at the edge of sight, leaning toward it.
    projected.copy(goal).applyMatrix4(camera.matrixWorldInverse);
    const behind = projected.z > -.2;
    let x: number, y: number;
    if (behind) {
      // Behind the eyes: point the way round, from the side it lies on.
      const l = Math.hypot(projected.x, projected.y) || 1;
      x = projected.x / l * 2; y = projected.y / l * 2;
    } else {
      projected.applyMatrix4(camera.projectionMatrix);
      x = projected.x; y = projected.y;
    }
    const off = behind || Math.abs(x) > .85 || Math.abs(y) > .8;
    if (off) { const k = Math.max(Math.abs(x) / .85, Math.abs(y) / .8, 1e-3); x /= k; y /= k; }
    ember.style.opacity = '1';
    ember.style.left = `${(x + 1) / 2 * w}px`; ember.style.top = `${(1 - y) / 2 * h}px`;
    ember.classList.toggle('edge', off);
    ember.style.setProperty('--lean', `${Math.atan2(x, y)}rad`);
  }

  function drawCompass(camera: THREE.PerspectiveCamera, goal: THREE.Vector3 | null) {
    if (!flame) return;
    if (!goal) { flame.style.opacity = '0'; return; }
    camera.getWorldDirection(forward);
    const gx = goal.x - camera.position.x, gz = goal.z - camera.position.z, d = Math.hypot(gx, gz) || 1;
    const fl = Math.hypot(forward.x, forward.z) || 1, fx = forward.x / fl, fz = forward.z / fl;
    const angle = Math.atan2(fx * gz / d - fz * gx / d, fx * gx / d + fz * gz / d);
    const facing = Math.max(0, Math.cos(angle));
    const flicker = 1 + Math.sin(clock * 13) * .04 + Math.sin(clock * 7.3) * .03;
    flame.style.opacity = (.35 + .65 * facing ** 3).toFixed(2);
    flame.style.transform = `rotate(${(THREE.MathUtils.clamp(angle, -1.2, 1.2) * 38).toFixed(1)}deg) scale(${(flicker * (.85 + .3 * facing ** 3)).toFixed(3)})`;
  }

  return {
    /** Glowing prints, as observation lights. */
    get sights(): readonly SightLight[] { return sights; },
    /**
     * Once per frame. `remembering`: the eyes are shut to remember (lids fully closed).
     * `goal` is null where there is nowhere to lead.
     */
    update(dt: number, camera: THREE.PerspectiveCamera, goal: THREE.Vector3 | null, remembering: boolean, objective: string) {
      clock += dt;
      if (remembering && !wasShowing && goal) plan(camera.position, goal);
      if (!remembering && wasShowing && goal) { trailClock = 0; replan = 0; trailTime = TRAIL_SECONDS; }
      wasShowing = remembering;
      memory.classList.toggle('open', remembering);
      if (remembering) drawMemory(camera, goal, objective);
      trailTime = Math.max(0, trailTime - dt);
      const want = goal && trailTime > 0 ? 1 : 0;
      trail += (want - trail) * (1 - Math.exp(-dt / (want ? .4 : 1.2)));
      if (trail < .01 && !want) trail = 0;
      if (trail > 0 && goal) {
        trailClock += dt; replan -= dt;
        if (replan <= 0) { plan(camera.position, goal); replan = .8; }
      }
      drawPrints();
      drawCompass(camera, goal);
    },
    /** Clear everything (a new run). */
    reset() { trail = 0; trailTime = 0; prints = []; path = []; wasShowing = false; memory.classList.remove('open'); drawPrints(); },
  };
}
export type Wayfinding = ReturnType<typeof makeWayfinding>;
