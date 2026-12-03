# Visibility System — Design

## Component map

```
src/visibility.ts       isObserved()      Entry point, frustum + occlusion + reflection
src/illumination.ts     canReveal()       Light-aware sub-check
src/angels.ts           observationBounds()  Conservative AABB for all poses/yaws
src/world.ts            sightBlockers[]   Opaque geometry boxes (not obstacles)
```

## `isObserved` decision flow

```
eyesClosed?  ──YES──→  false (angel may move)
     │
     NO
     ↓
frustum.intersectsBox(padded)?  ──NO──→  check reflection → false
     │
     YES
     ↓
fullyHidden(origin, corners, solids)?  ──YES──→  check reflection → false
     │
     NO
     ↓
canReveal(padded, origin, lighting)?  ──NO──→  check reflection → false
     │
     YES
     ↓
true (angel is frozen)
```

Reflection path (when `reflectionEnabled`):
```
mirror bounds about y=0.006
frustum.intersectsBox(reflected)?  ──NO──→  false
     │
     YES
     ↓
fullyHidden(origin, reflectedCorners, solids)?  ──YES──→  false
     │
     NO
     ↓
footprint inside floor rect?  ──NO──→  false
     │
     YES
     ↓
fullyHidden(mirroredEye, corners, solids)?  ──YES──→  false
     │
     NO
     ↓
canReveal(padded, mirroredEye, lighting)?
```

## `fullyHidden` — single-solid rule

```typescript
function fullyHidden(from, points, solids) {
  return solids.some(solid =>
    !solid.containsPoint(from) &&
    points.every(p => crossesSolid(from, p, solid))
  );
}
```

`crossesSolid` uses a standard slab ray-AABB intersection. The key design choice: `solids.some(...)` requires a **single** solid to cover **all** corners. If you change this to `points.every(p => solids.some(solid => ...))`, you break the gap test and two side-by-side blockers can silently occlude the angel.

## `canReveal` — lighting model

**Point light (no direction):**
- Tests whether the closest point on the segment `eye→light` is within `sphere.radius + light.range` of the sphere center.
- This is a capsule-sphere intersection — it catches sightlines that pass near the lit sphere without being directly illuminated.

**Spotlight (direction + angle):**
- Inflates the test radius by `eye.distanceTo(light.position) + 0.06`.
- This makes a silhouette in front of a lit wall count as visible.
- The inflation also makes the check work correctly for the mirrored eye used in floor reflection, without needing GPU readback.

## Observation bounds

`observationBounds(proposedPosition?)` pre-computes the bounding box by:
1. Storing the max morph influence for each target.
2. For each of the 4 poses, fully applying that pose's morph weights.
3. Computing the mesh's world bounding box in that pose.
4. Taking the union of all 4 pose boxes at every morph influence ∈ [0,1].
5. Rotating that union box through all yaw angles to get the full rotational envelope.

The result is intentionally conservative — it may be slightly larger than the actual mesh at any given moment, but it never underestimates.

## Navigation obstacles vs sight blockers

`obstacles` (from `src/world.ts`) are walkable collision boxes used by the pathfinder. They are **explicitly excluded** from `sightBlockers`. A chest-high crate that blocks walking does not block sightlines to a 2.65 m tall statue.

`sightBlockers` are opaque architectural elements: walls, pillars, solid doors. They are Box3 instances in world space, pre-computed at world build time.

## Testing strategy

Tests are in three files:
- `tests/visibility.test.ts` — Pure `isObserved` unit tests with synthetic geometry
- `tests/illumination.test.ts` — `canReveal` and light-aware visibility
- `tests/angel-capture.test.ts` — End-to-end capture tests using the shipped `angel-game.glb`

The `angel-capture` tests load the actual GLB via `@gltf-transform` + `meshoptimizer` without WebGL. This catches regressions in the observation bounds that only manifest with the real mesh's wide wings and long reaching pose.
