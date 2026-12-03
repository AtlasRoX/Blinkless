import * as THREE from 'three';

/**
 * A fixed budget of point lights.
 *
 * Forward rendering pays for every point light in every lit fragment, and three.js
 * unrolls the light loop into each shader, so each light makes every shader both
 * slower to run and slower to compile (very much so through Direct3D on Windows).
 * The chapel has about two dozen point lights (candles, lamps, lanterns), but only
 * a handful matter from any one place.
 *
 * Every frame this keeps exactly `budget` of them visible: the ones that most light
 * what the camera can see. Hidden lights are skipped by the renderer, and because the
 * number of visible lights never changes, no shader is ever recompiled. A light must
 * clearly beat the weakest chosen one to take its place, so choices do not flicker.
 */
export function makeLightPool(scene: THREE.Scene, budget: number, spotBudget = Infinity) {
  const points: THREE.PointLight[] = [], spots: THREE.SpotLight[] = [];
  scene.traverse((o) => {
    if ((o as THREE.PointLight).isPointLight) points.push(o as THREE.PointLight);
    // Shadow-casting spots (the moon, the flashlight) are never pooled: their shadow maps are part of every shader.
    if ((o as THREE.SpotLight).isSpotLight && !(o as THREE.SpotLight).castShadow) spots.push(o as THREE.SpotLight);
  });
  const pools = [makePool(points, budget), makePool(spots, spotBudget)];
  return {
    lights: points, budget: Math.min(budget, points.length),
    update(camera: THREE.Camera) { for (const p of pools) p.update(camera); },
  };
}

type Pooled = THREE.PointLight | THREE.SpotLight;
function makePool(lights: Pooled[], budget: number) {
  const chosen = new Set<Pooled>();
  const score = new Map<Pooled, number>();
  const at = new THREE.Vector3(), toward = new THREE.Vector3(), forward = new THREE.Vector3();
  const frustum = new THREE.Frustum(), viewProjection = new THREE.Matrix4(), reach = new THREE.Sphere();

  function update(camera: THREE.Camera) {
    camera.getWorldDirection(forward);
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    // A light under a hidden parent is not drawn whatever its own flag says; counting
    // it would change the number of lights the renderer sees.
    const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
    const eligible = lights.filter((l) => l.parent && shown(l.parent));
    for (const l of eligible) {
      // How much it lights what is in view: its strength over distance, its reach
      // within the frustum, and a little more for what is in front of the eye.
      const strength = l.intensity;
      if (strength <= .001) { score.set(l, 0); continue; }
      l.getWorldPosition(at);
      const range = l.distance || 12, d2 = at.distanceToSquared(camera.position);
      reach.set(at, range);
      const seen = frustum.intersectsSphere(reach) ? 1 : .2;
      const ahead = .75 + .25 * Math.max(0, toward.subVectors(at, camera.position).normalize().dot(forward));
      score.set(l, strength * range * range / (range * range + d2) * seen * ahead);
    }
    for (const l of [...chosen]) if (!eligible.includes(l)) chosen.delete(l);
    const ranked = eligible.sort((a, b) => score.get(b)! - score.get(a)!);
    const want = new Set(ranked.slice(0, budget));
    // Hysteresis: keep a chosen light unless a newcomer is clearly stronger.
    const weakest = Math.min(...ranked.slice(0, budget).map((l) => score.get(l)!));
    for (const l of [...chosen]) {
      if (want.has(l)) continue;
      const rival = ranked.find((c) => want.has(c) && !chosen.has(c));
      if (rival && score.get(rival)! > score.get(l)! * 1.3 + .02) chosen.delete(l);
    }
    for (const l of ranked) { if (chosen.size >= budget) break; if (!chosen.has(l) && score.get(l)! >= weakest) chosen.add(l); }
    for (const l of ranked) { if (chosen.size >= budget) break; chosen.add(l); }
    while (chosen.size > budget) { const drop = [...chosen].sort((a, b) => score.get(a)! - score.get(b)!)[0]; chosen.delete(drop); }
    for (const l of lights) l.visible = chosen.has(l);
  }

  return { update };
}

export type LightPool = ReturnType<typeof makeLightPool>;
