# Visibility System — Requirements

## Overview

The visibility system decides whether an angel is currently observed by the player. It is the game's most critical invariant: getting it wrong in either direction (false negative = angel moves while watched; false positive = angel freezes when it shouldn't) breaks the core mechanic.

## Requirements

### REQ-V01 Conservative rule

- When any part of an angel's bounding volume is visible, `isObserved` returns `true`.
- When uncertain, `isObserved` returns `true`. Uncertainty must never release a frozen angel.
- The only state that definitively releases a visible angel is `eyesClosed: true` (fully closed eyes, not the blink animation).

### REQ-V02 Frustum check

- An angel whose padded bounding box does not intersect the camera frustum is not in view.
- The padding scalar is `0.035` (small safety margin for screen-edge pixels and floating-point precision).
- Frustum check uses the camera's current projection and world matrices.

### REQ-V03 Occlusion — single-solid rule

- An angel is considered occluded only when a **single** solid fully blocks all corners of its bounding box from the camera eye.
- Two side-by-side blockers, each covering half the corners, do **not** count as full occlusion.
- This prevents invisible gaps between geometry pieces from silently releasing the angel.
- Occlusion blockers are sourced from `sightBlockers` in `src/world.ts`. Navigation `obstacles` are explicitly excluded.

### REQ-V04 Lighting — darkness rule

- In complete darkness (`ambient: false`, no lights in range), `canReveal` returns `false` and the angel is not revealed by sight alone.
- Ambient light always reveals.
- A spotlight reveals a silhouette in front of a lit background even when the angel's center misses the beam directly — the test radius is inflated by the eye-to-light separation.
- Missing lighting information is fail-closed (treat as ambient = observable).

### REQ-V05 Floor reflection

- The damp floor acts as a mirror. An angel observable via its floor reflection counts as observed.
- `isObserved` mirrors the bounds about `y = reflectionHeight (0.006)` and repeats the full frustum + occlusion + lighting checks for the reflected path.
- Both legs must be unblocked: eye→floor and floor→statue.
- The footprint of the reflection path is clamped to the physical floor rectangle (±7.7 m × ±15.7 m).
- Reflection checks are only performed when `camera.userData.reflectionEnabled` is set.

### REQ-V06 Observation bounds correctness

- `Angel.observationBounds()` must return a bounding box that conservatively encloses the angel's mesh at every morph pose and every yaw angle.
- Using `new THREE.Box3().setFromObject(angel.group, true)` (current-pose only) is not sufficient and must not be used in place of `observationBounds()`.

### REQ-V07 Proposed-step visibility

- Before an angel takes a movement step, the proposed destination's `observationBounds` is also checked.
- A step into view is blocked entirely; the angel does not translate, rotate, or change pose.
- The corridor between the current position and the proposed position is also checked (a step cannot cross a visible gap).

### REQ-V08 No rendering or frame-timing dependencies

- `isObserved` and `canReveal` are pure functions of their arguments.
- They must not read GPU state, DOM layout, or frame timing.
- This allows them to be tested headlessly with the Node.js test runner.

## Acceptance criteria

All tests in `tests/visibility.test.ts`, `tests/illumination.test.ts`, and `tests/angel-capture.test.ts` must pass:

```sh
node --import tsx --test tests/visibility.test.ts tests/illumination.test.ts tests/angel-capture.test.ts
```

Specific cases that must pass:
- Wing sliver beside a column freezes the entire angel.
- Navigation colliders are not treated as opaque.
- Two side-by-side blockers covering corners do not conceal a central gap.
- Full opaque cover behind (not in front of) the target does not block observation.
- A floor reflection from behind a wall is blocked correctly.
- An unlit angel is not revealed by looking in its direction in pitch darkness.
- A dark step cannot cross a lit beam even when both endpoints are unlit.
- The shipped `angel-game.glb` mesh catches a player looking away with and without flashlight.
