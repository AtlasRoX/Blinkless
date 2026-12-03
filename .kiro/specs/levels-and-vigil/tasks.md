# Levels and Vigil — Tasks
## Task 1: Verify existing level and vigil tests
- [ ] Run `node --import tsx --test tests/levels.test.ts tests/vigil.test.ts` and confirm both pass.
- [ ] Confirm `'the crypt stair and tower stair carry the floor between levels without a seam'` covers REQ-01 (endpoints) and REQ-02 (monotonic, step-size limits).
- [ ] Confirm `'a body can pass every doorway between floors'` covers REQ-03 and asserts `FLOORS.length >= 8`.
- [ ] Confirm `'the vigil is fair: balanced eyes reach Lauds, a favoured side does not save the other'` covers REQ-07, including `LAUDS_AT === VIGIL_SECONDS`.
## Task 2: Floor-height edge cases
- [ ] Add regression test: `floorAt` returns `0` for a point outside every region (for example `(0, 0)` and `(20, 20)`).
- [ ] Add regression test: `floorAt` clamps the ramp parameter, so a point inside `crypt stair` but north of `z0 = -16.3` returns `0`, not a positive value.
- [ ] Add regression test: `onFloors(x, z, r)` is false within `r` of a region edge and true just beyond it (strict `inside`).
- [ ] Add regression test: in the overlap of `tower flight` and `gallery` the earlier region (`tower flight`) wins (REQ-01).
## Task 3: Place names
- [ ] Add regression test: `placeName` returns the expected string for one point in each branch (`THE ANCHORHOLD`, `THE CHAMBER`, `THE CRYPT`, `THE TOWER`, `THE TOWER STAIR`, `THE SACRISTY`, `THE WATCH-HOUSE`, `THE ARCHIVE`, `THE SANCTUARY`, `SAINT ORISON’S CHAPEL`), REQ-05.
## Task 4: Level wiring in world and angels
- [ ] Add regression test: `insideFloor` in `src/world.ts` (or a rebuilt equivalent) accepts a point on `undercroft` and `gallery`. If `world.ts` cannot be imported headless, record that and test `onFloors` only.
- [ ] Add regression test: an `Angel` stepping onto the crypt stair takes its y from `floorAt` (extend `tests/angel-collision.test.ts` helpers).
- [ ] Manually verify in the browser: walk nave → crypt → chamber and nave → tower → gallery; the camera height follows the floor and the HUD location changes.
## Task 5: Vigil behaviour (not covered by tests)
- [ ] Add regression test: `makeVigil` with a stub world — an observed Veiled keeps `progress[i]` unchanged and an unobserved one gains `dt * VIGIL_PACE`.
- [ ] Add regression test: `progress[i]` is capped at 1 and `update` returns that index; returns `-1` when none has arrived.
- [ ] Add regression test: `update` returns `-1` and moves nothing before `start` and after `stop`.
- [ ] Add regression test: with `eyesClosed = true` both Veiled advance; with lighting `undefined` and a Veiled in the frustum neither advances (fail-closed).
- [ ] Add regression test: a Veiled hidden by two side-by-side blockers that each cover half the corners still counts as observed (single-solid rule applies to the vigil).
- [ ] Add regression test: `start(eye, [t0, t1])` places each Veiled at the lerped point on its `LINES` entry.
## Task 6: Vigil integration in the browser
- [ ] Use `window` debug `advanceVigil(seconds)` to confirm first light fires at 75 s and `vigil.stop()` leaves both Veiled in place.
- [ ] Stand up during the vigil (hold movement for 0.45 s) and confirm `breakWatch` sets beat `'broken'` and re-activates the angels.
- [ ] Let one Veiled go unwatched for 48 s and confirm `caughtByVeiled` shows "It was within reach."
## Task 7: Tuning
- [ ] Add regression test: `nameMaterials` names unnamed materials and arrays (`prefix.key.0`) and keeps existing names.
- [ ] Add regression test: `applyMaterialTuning` sets `transparent = true` when `opacity < 1` and ignores fields the material lacks.
- [ ] Add regression test: `applyTuning` applies overrides by `material.name` across a traversed group.
- [ ] Add regression test: `artFilter` omits neutral values and a zero hue.
- [ ] Add regression test: `loadTuning` returns `emptyTuning()` when `fetch` rejects or returns non-OK (stub `globalThis.fetch`).
## Task 8: Watch book content
- [ ] Add regression test: `BOOK.length === 4` and exactly one spread has `reversal: true`.
- [ ] Add regression test: `CYLINDER_LINES.length === 8` and `SIGNED` has non-empty `left` and `right`.
- [ ] Manually verify the book UI: last spread shows `CLOSE THE BOOK`, the reversal spread triggers the story reversal beat, and ending A shows `SIGNED` with no page count.
## Task 9: Release check
- [ ] `npm test` — all tests pass.
- [ ] `npm run build` — zero TypeScript errors.
- [ ] `npm run check:release` — no credential patterns, manifest verified.
