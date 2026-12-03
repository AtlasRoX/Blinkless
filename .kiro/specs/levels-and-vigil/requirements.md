# Levels and Vigil — Requirements
## Overview
This spec documents four existing modules and how `src/main.ts` wires them: `src/levels.ts` (floor heights for the crypt and west tower), `src/vigil.ts` (the Chapter V "Lauds" vigil, where two Veiled figures advance while unwatched), `src/tuning.ts` (inspector-authored appearance overrides), and `src/watchbook.ts` (the Book of the Watch content). It describes current behaviour; it does not propose code changes.
## Requirements
### REQ-01 Floor height is a pure function of (x, z)
- `FLOORS` in `src/levels.ts` lists eight `FloorRegion`s: `crypt stair`, `undercroft`, `anchorhold`, `chamber`, `tower stair`, `tower flight`, `tower landing`, `gallery`.
- WHEN `floorAt(x, z)` is called with a point inside no region THEN it SHALL return `0` (nave level).
- WHEN a region's `y` is a number THEN `floorAt` SHALL return that number; WHEN `y` is a `{ z0, y0, z1, y1 }` ramp THEN `floorAt` SHALL interpolate linearly along z, clamped to `[0, 1]`.
- WHEN two regions overlap THEN the earlier entry in `FLOORS` SHALL win (first match in the loop).
- The constants `CRYPT_FLOOR` (-3.2), `GALLERY_FLOOR` (5.5), `CRYPT_DOOR` and `TOWER_DOOR` are the only values other modules (`src/annex.ts`, `src/world.ts`) use to place geometry on these floors.
### REQ-02 Stairs have no seams
- WHEN a body walks the crypt stair from the nave door to the undercroft THEN `floorAt` SHALL decrease monotonically from 0 to `CRYPT_FLOOR` with no single-step drop of 0.05 m or more (sampled at 0.05 m).
- WHEN a body walks the tower stair, landing and second flight THEN `floorAt` SHALL rise monotonically from 0 to `GALLERY_FLOOR / 2` and then `GALLERY_FLOOR`, with no single-step rise of 0.05 m (first flight) or 0.06 m (second flight) or more.
### REQ-03 Doorways are passable
- WHEN a body of radius 0.23 m stands at the sampled doorway points between nave, crypt stair, undercroft, anchorhold, chamber, tower stair, landing and gallery THEN `onFloors(x, z, r)` or the nave rectangle SHALL contain it.
- `onFloors(x, z, r)` SHALL require the point to be more than `r` inside a region's edges (`inside`).
### REQ-04 Walkability and height are consumed consistently
- `insideFloor` in `src/world.ts` SHALL include `onFloors(x, z, r)`, so `canStand` accepts crypt and tower floors.
- In `src/main.ts`, WHEN the player moves THEN `player.y` SHALL be `floorAt(player.x, player.z) + 1.68`.
- In `src/angels.ts`, `Angel.update` SHALL set a candidate step's y from `floorAt(nx, nz)`.
- `teleport` in the `window` debug API of `src/main.ts` SHALL use `floorAt(x, z) + 1.68`.
### REQ-05 Location line
- `placeName(x, z)` SHALL return, in this order: `THE ANCHORHOLD` / `THE CHAMBER` / `THE CRYPT` for z < -15.7; `THE TOWER` (floor above 4 m) or `THE TOWER STAIR` for z > 16; `THE SACRISTY` for x > 8; `THE WATCH-HOUSE` (z < 0) or `THE ARCHIVE` for x < -8; `THE SANCTUARY` for z < -9; otherwise `SAINT ORISON’S CHAPEL`.
- `src/main.ts` SHALL write that value to the `location` element each frame it updates the HUD.
### REQ-06 The vigil: Veiled advance only while unwatched
- `makeVigil(world)` SHALL return an object with `progress` (two numbers), `active`, `start`, `stop` and `update`.
- WHEN `start(eye, at)` is called THEN `active` SHALL be true, `progress[i]` SHALL be set from `at` (default `[0, 0]`), each Veiled SHALL be placed on its line, and `world.moon.shadow.needsUpdate` SHALL be set.
- WHEN `update` runs while inactive THEN it SHALL return `-1` and change nothing.
- WHEN a Veiled figure's bounding box (`Box3.setFromObject`) is observed per `isObserved(camera, box, eyesClosed, sightBlockers, lighting)` THEN it SHALL NOT advance and `sound.stopScrape(60 + i)` SHALL be called.
- WHEN it is not observed THEN `progress[i]` SHALL grow by `dt * VIGIL_PACE`, capped at 1, and the figure SHALL be moved with `world.moveVeiled` facing the watcher.
- WHEN a Veiled is moving THEN `sound.scrape(x, z, 60 + i)` SHALL fire at most every 1.5 s per figure (`nextScrape`), and the moon shadow SHALL refresh at most every 0.35 s (`shadowClock`).
- `update` SHALL return the index of the first Veiled with `progress >= 1`, else `-1`.
### REQ-07 The vigil is fair
- `VIGIL_SECONDS` SHALL equal `LAUDS_AT` in `src/story.ts` (75).
- WHEN the player watches each Veiled half the time THEN neither SHALL reach arm's length (`VIGIL_SECONDS * .5 * VIGIL_PACE < .85`).
- WHEN the player favours one side about 65/35 THEN the other SHALL arrive by dawn (`VIGIL_SECONDS * .65 * VIGIL_PACE >= 1`).
- WHEN a Veiled is never watched THEN it SHALL arrive before 70% of the vigil (`1 / VIGIL_PACE < VIGIL_SECONDS * .7`).
### REQ-08 Vigil wiring and capture
- WHEN the load sequence in `src/main.ts` finishes building the world THEN `vigil = makeVigil(world)` SHALL be created.
- WHEN `Story` calls `host.beginVigil()` THEN `src/main.ts` SHALL call `kneelAtRail()`, `vigil.start(KNEEL_EYE)` and raise `checkpoint.chapter4` to at least 3.
- WHEN `Story` calls `host.endVigil()` (first light) or the game resets THEN `vigil.stop()` SHALL be called.
- WHEN `mode === 'playing'` and `vigil.active` THEN each frame SHALL call `vigil.update(dt, camera, eyesClosed, lighting, camera.position, sound)`; a result `>= 0` SHALL call `caughtByVeiled(i)`.
- `caughtByVeiled` SHALL turn the camera to the figure, set the death note "It was within reach." and enter `'caught'` mode.
- Standing for more than 0.45 s of movement input while kneeling SHALL call `standUp()` and, in beat `'vigil'`, `story.breakWatch()`.
- The Veiled's own navigation colliders (`veiledObstacles` in `src/world.ts`) SHALL follow `moveVeiled` and be parked at x = 1e6 by `restoreVeiled`.
### REQ-09 Observation invariants apply to the Veiled
- The vigil SHALL use `isObserved` with `sightBlockers`; it SHALL NOT implement its own visibility test.
- Per `visibility-rules.md`, uncertainty SHALL freeze a Veiled (conservative), and only a single solid hiding the full box releases it.
- Closed eyes (`eyesClosed === true`) release both Veiled; this is the same blink rule as the angels.
### REQ-10 Tuning overrides
- `loadTuning()` SHALL fetch `/tuning.json` with `cache: 'no-store'` and return `emptyTuning()` on a non-OK response or any thrown error.
- `loadTuning()` SHALL default missing `materials` and `art` to `{}`.
- `nameMaterials(prefix, materials)` SHALL give an unnamed material the name `prefix.key` (`prefix.key.i` for arrays longer than one) and SHALL NOT overwrite an existing name.
- `applyMaterialTuning` SHALL only set fields present in the tuning and that exist on the material; an `opacity` below 1 SHALL also set `transparent = true`.
- `applyTuning(root, tuning)` SHALL match materials by `material.name`.
- `artFilter` SHALL omit `brightness`, `contrast` and `saturate` equal to 1, and omit a zero `hue`.
- In `src/main.ts`, `applyArtTuning` SHALL run when `loadTuning()` resolves, and `applyTuning(scene, ...)` SHALL run after the world, angels, cherubs and hands are loaded.
### REQ-11 The Book of the Watch
- `BOOK` SHALL be an array of four `Spread`s; exactly one (index 3) SHALL have `reversal: true`.
- `SIGNED` SHALL be a `Spread` whose left page repeats Ambrose's last entry and whose right page carries Ellis's signature.
- `CYLINDER_LINES` SHALL hold eight caption strings for Ashcombe's cylinder.
- `ui.book(open, spread)` in `src/main.ts` SHALL render `BOOK[spread]`, show `spread+1 / BOOK.length`, and label the button `CLOSE THE BOOK` on the last spread, otherwise `TURN THE PAGE`.
- `Story.openBook` and `Story.turn` SHALL call `reversal()` when the shown spread has `reversal`; turning past the last spread SHALL close the book.
- The ending-A card SHALL fill the book view from `SIGNED` with no count or button label.
## Acceptance criteria
- `node --import tsx --test tests/levels.test.ts tests/vigil.test.ts` passes.
- `npm run build` reports no TypeScript errors.
- A Chapter V run reaches first light at 75 s when the player alternates gaze between the two Veiled.
- A player who never looks at one Veiled is caught before first light.
