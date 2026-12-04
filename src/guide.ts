import * as THREE from 'three';
import type { Beat } from './story';
import type { Station } from './world';
import type { SightLight } from './illumination';

/** The glow fades out once the player is this close to the goal (metres). */
export const GUIDE_NEAR = 3;
/** How far the glow could reveal a statue standing against it (for observation). */
export const GUIDE_SIGHT = .6;

/**
 * Which station the night wants the player at next, or null where the player should
 * find the way alone (Chapter I, the Strepitus, the vigil) or is already there.
 */
export function guideStation(beat: Beat, hasKey: boolean, oil: boolean): Station['id'] | null {
  switch (beat) {
    case 'sacristy': return 'power';
    case 'restored': case 'return': return hasKey ? 'book' : 'key';
    case 'matins': return hasKey ? 'book' : 'key';
    case 'hidden': return 'light';
    case 'carry': return 'windlass';
    case 'lowered': return oil ? 'lamp' : 'oil';
    case 'kneel': return 'rail';
    case 'choice': return 'sign';
    default: return null;
  }
}

/** A soft round glow texture, drawn once. */
function glowTexture() {
  const size = 64, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!, r = size / 2;
  const fill = g.createRadialGradient(r, r, 0, r, r, r);
  fill.addColorStop(0, 'rgba(255,236,200,1)');
  fill.addColorStop(.25, 'rgba(255,190,120,.55)');
  fill.addColorStop(1, 'rgba(255,160,90,0)');
  g.fillStyle = fill; g.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Light guidance: one faint warm glow at the next goal, like a candle left burning there.
 * It lights nothing (no THREE.Light, so the light pool and every shader stay as they are),
 * and walls hide it. While it shows, it is also reported as a small sight light, so a
 * statue silhouetted against it counts as seen: guidance can only make statues hold still.
 */
export function makeGuide(scene: THREE.Scene) {
  const material = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc58a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const sprite = new THREE.Sprite(material);
  sprite.name = 'Guide glow';
  sprite.scale.setScalar(.22);
  // Always in the scene and visible (opacity 0 when idle), so its shader compiles with the rest.
  scene.add(sprite);
  const at = new THREE.Vector3();
  let strength = 0, clock = 0, has = false;
  let sight: SightLight | null = null;
  return {
    /** The glow as an observation light while it shows, else null. */
    get sight() { return sight; },
    /** Move toward the target (or fade out with none); call once per frame. */
    update(dt: number, target: THREE.Vector3 | null, eye: THREE.Vector3) {
      clock += dt;
      if (target && (!has || at.distanceToSquared(target) > .01)) {
        // A new goal: the glow starts again from nothing rather than sliding across the chapel.
        if (strength < .02) { at.copy(target); has = true; } else target = null;
      }
      const distance = Math.hypot(eye.x - at.x, eye.z - at.z);
      const want = has && target !== null && distance > GUIDE_NEAR ? 1 : 0;
      strength += (want - strength) * (1 - Math.exp(-dt / (want > strength ? 1.6 : .5)));
      sprite.position.copy(at).y += .18;
      // A candle's halo reads larger from far off: keep it a few pixels wide across the nave.
      sprite.scale.setScalar(THREE.MathUtils.clamp(distance * .05, .3, .9));
      const pulse = .72 + .28 * Math.sin(clock * 1.9) * Math.sin(clock * .7 + 1);
      material.opacity = strength * pulse;
      sight = strength > .02 ? { position: sprite.position.clone(), range: Math.max(GUIDE_SIGHT, sprite.scale.x) } : null;
    },
  };
}
export type Guide = ReturnType<typeof makeGuide>;
