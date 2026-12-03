import * as THREE from 'three';
import { isObserved } from './visibility';
import { sightBlockers, type makeWorld } from './world';
import type { ObservationLighting } from './illumination';
import type { Soundscape } from './audio';

type World = Awaited<ReturnType<typeof makeWorld>>;

/**
 * The final vigil (Chapter V, STORY.md). The lamp holds the Carved and the
 * cherubs; it does not hold the Veiled. "The eldest heed nothing but the eye."
 *
 * One Veiled stands on each side of the rail. While one goes unwatched it comes
 * on along its line toward the kneeling watcher; while it is seen it stands.
 * Nobody can watch both, so the player swings their gaze between them. Tuned so
 * that a careful player keeps both just out of reach until first light, and a
 * player who favours one side lets the other reach them.
 */

/** Seconds from kneeling to first light. */
export const VIGIL_SECONDS = 75;
/** Share of its line a Veiled covers for each second it goes unwatched. */
export const VIGIL_PACE = 1 / 48;
/** From each side of the rail to arm's length beside the kneeling watcher. */
const LINES = [
  { from: new THREE.Vector3(-3.4, 0, -9.2), to: new THREE.Vector3(.72, 0, -10.62) },
  { from: new THREE.Vector3(6.35, 0, -10.85), to: new THREE.Vector3(2.68, 0, -10.6) },
];

export function makeVigil(world: World) {
  const progress = [0, 0];
  const nextScrape = [0, 0];
  const box = new THREE.Box3();
  let active = false, shadowClock = 0;
  const place = (i: number, eye: THREE.Vector3) => {
    const line = LINES[i], t = progress[i];
    const x = THREE.MathUtils.lerp(line.from.x, line.to.x, t), z = THREE.MathUtils.lerp(line.from.z, line.to.z, t);
    // The scan faces +X: turn that toward the watcher.
    world.moveVeiled(i, x, z, Math.atan2(-(eye.z - z), eye.x - x));
  };
  return {
    progress,
    get active() { return active; },
    /** Set both Veiled at the start of their lines (they are moved while unseen). */
    start(eye: THREE.Vector3, at: readonly number[] = [0, 0]) {
      active = true;
      at.forEach((t, i) => { progress[i] = t; place(i, eye); });
      world.moon.shadow.needsUpdate = true;
    },
    /** Lauds: they sleep in the stone where they stand. */
    stop() { active = false; },
    /** Moves whichever Veiled is unwatched. Returns the index of one that has reached arm's length, or -1. */
    update(dt: number, camera: THREE.Camera, eyesClosed: boolean, lighting: ObservationLighting, eye: THREE.Vector3, sound?: Soundscape) {
      if (!active) return -1;
      let moved = false;
      world.veiledFigures.forEach((figure, i) => {
        box.setFromObject(figure);
        if (isObserved(camera as THREE.PerspectiveCamera, box, eyesClosed, sightBlockers, lighting)) { sound?.stopScrape?.(60 + i); return; }
        progress[i] = Math.min(1, progress[i] + dt * VIGIL_PACE);
        place(i, eye);
        moved = true;
        nextScrape[i] -= dt;
        if (nextScrape[i] <= 0) { sound?.scrape(figure.position.x, figure.position.z, 60 + i); nextScrape[i] = 1.5; }
      });
      if (moved) { shadowClock -= dt; if (shadowClock <= 0) { world.moon.shadow.needsUpdate = true; shadowClock = .35; } }
      return progress.findIndex((p) => p >= 1);
    },
  };
}

export type Vigil = ReturnType<typeof makeVigil>;
