---
inclusion: fileMatch
fileMatchPattern: "src/visibility.ts,src/illumination.ts,src/angels.ts,tests/visibility.test.ts,tests/illumination.test.ts,tests/angel-capture.test.ts"
---

# Blinkless — Visibility & Observation Rules

This steering file loads automatically when you are editing files in the core observation system.

## The contract

`isObserved(camera, bounds, eyesClosed, solids, lighting)` returns `true` if any part of the angel's bounding volume is observable by the player. **Uncertainty always resolves to `true` (observed/frozen), never `false` (free to move).**

## Decision chain

1. If `eyesClosed` → return `false` immediately (fully closed eyes release the angel).
2. If the padded bounds **do not** intersect the camera frustum → not visible from this direction.
3. If a **single** solid fully occludes every corner → `fullyHidden` is true, angel is hidden.
4. If `canReveal` returns `false` → no light source (or ambient) can reveal it, angel is hidden in darkness.
5. Otherwise → angel is observed (frozen).
6. **Floor reflection path:** mirror bounds about the damp floor, repeat frustum + occlusion + lighting checks for both legs (eye→floor and floor→statue). If either leg is blocked, the reflection is not counted. The footprint must land inside the physical floor rectangle (±7.7 m × ±15.7 m).

## Critical invariants

### Single-solid occlusion (`fullyHidden`)
Two blockers side by side, each covering half the corners, do **not** count as full occlusion. Only a single solid whose shadow encloses the entire bounding volume counts. This is intentional: it prevents invisible gaps between blockers from silently releasing the angel.

```typescript
// CORRECT: one solid must cover all points
return solids.some(solid => !solid.containsPoint(from) &&
  points.every(p => crossesSolid(from, p, solid)));

// WRONG: don't allow multiple solids to collectively hide the angel
return points.every(p => solids.some(solid => crossesSolid(from, p, solid)));
```

### Lighting fail-closed (`canReveal`)
- `lighting === undefined` → `true` (assume observable — missing info is not darkness).
- `lighting.ambient === true` → `true` (ambient always reveals).
- `lighting.lights` empty + `ambient: false` → `false` (pitch dark).
- Spotlights inflate the test radius by the eye-to-light distance to catch silhouettes in front of lit backgrounds.

### Observation bounds
`observationBounds()` returns a conservative AABB covering **all four morph poses at all yaw angles**. Never substitute `new THREE.Box3().setFromObject(angel.group, true)` — that only covers the current pose.

### Blink timing
Blinking (`eyesClosed: true`) is the only state that fully releases an angel that would otherwise be observed. Partial blinks (the blink overlay animation before eyes are fully closed) do not count. The `eyesClosed` flag must be `true` for the entire frame for movement to be permitted.

## Tests to run after any change here

```sh
node --import tsx --test tests/visibility.test.ts tests/illumination.test.ts tests/angel-capture.test.ts
```

All tests in these three files must pass before merging changes to visibility or illumination logic.

## What NOT to change without a full test run

- The `crossesSolid` slab intersection algorithm
- The `fullyHidden` aggregation logic
- The reflection footprint clamp values (`±7.7`, `±15.7`)
- The `reflectionHeight` constant (`0.006`)
- The bounds padding scalar (`0.035`)
- The `canReveal` spotlight radius inflation (`eye.distanceTo(light.position) + 0.06`)
