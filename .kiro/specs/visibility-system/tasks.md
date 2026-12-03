# Visibility System — Tasks

## Task 1: Run the full visibility test suite

```sh
node --import tsx --test tests/visibility.test.ts tests/illumination.test.ts tests/angel-capture.test.ts
```

All tests must pass with zero failures.

- [ ] `tests/visibility.test.ts` — 12 tests
- [ ] `tests/illumination.test.ts` — 10 tests  
- [ ] `tests/angel-capture.test.ts` — 8 tests

## Task 2: Verify single-solid occlusion rule

Review `fullyHidden` in `src/visibility.ts`:

- [ ] Confirm it uses `solids.some(solid => points.every(...))` — single solid covers all corners.
- [ ] Confirm it does NOT use `points.every(p => solids.some(...))` — that would break the gap test.
- [ ] Run the `'separate blockers covering the corners cannot conceal a visible central gap'` test specifically.

## Task 3: Verify navigation obstacles are excluded from sight blockers

- [ ] Confirm `obstacles` from `src/world.ts` are not included in `sightBlockers`.
- [ ] Run the `'a navigation collider must not masquerade as opaque stone'` test.

## Task 4: Verify floor reflection path

- [ ] Confirm `camera.userData.reflectionEnabled` gates the reflection check.
- [ ] Run `'a wall hiding both the statue and the floor reflection permits movement'`.
- [ ] In-game (High quality mode): confirm that an angel visible only in the floor reflection is frozen.

## Task 5: Verify lighting fail-closed behaviour

- [ ] Run `'looking directly at an unlit angel does not prevent capture in pitch darkness'`.
- [ ] Confirm `canReveal` returns `true` (observable) when `lighting` is `undefined`.
- [ ] Confirm `canReveal` returns `false` (not observable) when `ambient: false` and `lights` is empty.

## Task 6: Verify observation bounds cover all poses

- [ ] Run `'bounds include every morph pose and any facing direction'`.
- [ ] Confirm that `observationBounds()` produces a box that contains the actual mesh bounds for all 4 poses at 5+ yaw angles.

## Task 7: Verify proposed-step visibility blocking

- [ ] Run `'a step cannot cross a visible gap between two concealed endpoints'`.
- [ ] Run `'a proposed step into view cannot translate, turn, or change the pose'`.
- [ ] In-game: confirm angels do not teleport across a gap in the player's field of view.

## Task 8: Shipped mesh regression test

- [ ] Run `tests/angel-capture.test.ts` — this loads the actual `public/assets/angel-game.glb`.
- [ ] All 8 tests must pass.
- [ ] Pay specific attention to `'the shipped angel catches a player looking away'` — it tests 5 yaw angles × 2 flashlight states = 10 scenarios.

## Task 9: Performance check

- [ ] Profile `isObserved` in a 60-fps session with 2 angels using browser DevTools.
- [ ] No allocations of `Vector3`, `Box3`, `Matrix4`, or `Frustum` per frame in the hot path.
- [ ] Confirm `camera.getWorldPosition` and `Frustum.setFromProjectionMatrix` are not called more than once per angel per frame.
