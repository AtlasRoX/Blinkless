# Annex and Cherubs — Requirements
## Overview
This spec documents two existing modules: `src/annex.ts` (the watch-house, the crypt with Orison's anchorhold and the 1887 chamber, the west tower with the passing bell, the churchyard, and Hollowcombe village in the distance) and `src/cherubs.ts` (statues that move only while unobserved). It also records how `src/main.ts`, `src/world.ts`, `src/story.ts`, `src/angels.ts` and `src/visibility.ts` interact with them. It describes current behaviour; it does not propose code changes.
## Requirements
### REQ-01 The annex is built into the chapel's own pipeline
- `buildAnnex(kit: AnnexKit)` SHALL receive the scene, the shared `rng`, the shared `obstacles` array, the chapel's `box`, `cylinder`, `line`, `arch`, `add` helpers, the shared materials (`stone`, `floor`, `wood`, `trim`, `darkStone`, `metal`, `brass`, `black`, `wax`, `ceiling`), `weather`, and an async `prop(name)` loader.
- `src/world.ts` SHALL call `buildAnnex` once during `makeWorld` and expose the result as `world.annex`; `world.annex.stations` SHALL be appended to the chapel's `stations`.
- `prop(name)` SHALL load `/assets/<name>.glb` and resolve to `null` when loading fails, so a missing prop does not stop the build.
- Floor heights and door positions SHALL come from `src/levels.ts` (`CRYPT_FLOOR`, `GALLERY_FLOOR`, `CRYPT_DOOR`, `TOWER_DOOR`), not from local copies.
### REQ-02 Interactable stations
- `world.annex.stations` SHALL include entries with ids `photo`, `cards`, `jar`, `portrait`, `letter`, `cylinder`, `bell` and `movement`.
- Each station SHALL have `{ id, position, object, label }`.
- Station positions SHALL be derived from exported constants where one exists: `LETTER`, `LAST_CYLINDER`, `BELL_ROPE`, `MOVEMENT`. `BELL` is the bell's own position.
- WHEN the player pulls the bell THEN `src/main.ts` SHALL aim the interaction at `world.annex.sally`; otherwise it SHALL aim at `station.position`.
### REQ-03 Navigation colliders and sight blockers are separate
- Solid walls and furniture built through `kit.box(..., solid = true)` SHALL push an `Obstacle` and, for `ry === 0`, a sight blocker (`world.ts` `box`).
- Obstacles pushed directly by `annex.ts` (`kit.obstacles.push`) SHALL block walking and `segmentBlocked` only. These are the cot, the chamber's rock walls (`y0: CRYPT_FLOOR`), the tower rail, and the clock movement. They SHALL NOT occlude sight.
- A navigation collider SHALL NOT masquerade as opaque stone (existing rule, tested in `tests/visibility.test.ts`).
- WHEN a wall starts below -0.5 m (crypt) THEN the obstacle SHALL carry `y0` so it does not block nave-level paths.
### REQ-04 Annex content constants
- `BURIED` SHALL list eighteen `[name, age, year]` entries (the Little Mourners); `headstones` SHALL be created from it, one mesh per entry.
- `plinths` SHALL hold the four empty plinth positions in the 1887 chamber.
- `BELL`, `BELL_ROPE`, `LETTER`, `LAST_CYLINDER`, `MOVEMENT` SHALL be exported `THREE.Vector3`s.
### REQ-05 Annex runtime behaviour
- `annex.update(time, powered, dt, dawn, flash)` SHALL be called from `world.update` each frame.
- WHEN `annex.toll()` is called THEN the bell SHALL swing for 6 s (`ringing` 0 to 6) and then reset to rest; `sally` and `rope` SHALL follow.
- WHEN `powered` is true THEN the clock wheels SHALL rotate.
- `jarLight.intensity` SHALL flicker around 1.1 every frame.
- `outdoor` materials SHALL get `envMapIntensity = .05 + e * 1.6 + flash * .8` with `e = smoothstep(dawn)`.
- `procession(f)` with `f < 0` SHALL hide the lantern glow and held lanterns and set `porchLight.intensity = 0`; with `f >= 0` it SHALL walk the lanterns up the path and ramp `porchLight` from `f = .75` to 1 (max 3.2).
- `standAtGate(on)` SHALL show or hide the villagers' held lanterns and, when `on`, call `procession(1)`.
- `villageLights(f)` SHALL clamp `f` to `[0, 1]` and light `round(f * 46)` village windows.
- `warm(on)` SHALL show every hidden piece for the load-time warm-up render and hide it again (except while `villagers` is true).
- `setSkyLight(texture)` SHALL set `envMap` on every outdoor material; `main.ts` SHALL call it with `PMREMGenerator.fromCubemap(annex.skyCube)` during load.
### REQ-06 Cherub catalogue
- `CHERUB_POSES` SHALL be `['mourning', 'silence']`.
- `PLACEMENTS` SHALL define nineteen cherubs: elevated ones on tombs, sills and the altar footpace, and floor ones in the sanctuary, nave, entrance and side rooms.
- `loadCherubs(scene)` SHALL load `/assets/cherub-mourning.glb` and `/assets/cherub-silence.glb`, merge each into one geometry, widen quantized attributes to Float32, and build a quarter-triangle simplified geometry (`MeshoptSimplifier`) with the same bounding box.
- Each cherub SHALL cast and receive shadows; a floor (non-elevated) cherub SHALL register an `Obstacle` in the shared `obstacles` (0.7 m square when `lying`, otherwise 0.48 m, `h = .7`).
- `detail(camera)` SHALL draw the simplified geometry beyond `LOD_DISTANCE = 6` m and the full one within.
### REQ-07 Cherubs move only while unobserved
- `update` SHALL return `false` immediately when `frozen` is true.
- WHEN a cherub is farther than `WAKE_RANGE = 15` m from the player THEN it SHALL be treated as unobserved and SHALL NOT act.
- WHEN a cherub is within range THEN `observed` SHALL be `isObserved(camera, boundsOf(c), eyesClosed, sightBlockers, lighting)` where `boundsOf` is the current mesh `Box3`.
- WHEN a cherub is observed THEN `unseen` SHALL reset to 0 and `acted` to false.
- WHEN a cherub has been unobserved for at least its `delay`, has not acted this look-away, and is at least 1.1 m from the player THEN it SHALL make exactly one move and set `acted = true`.
- A move SHALL: draw a new `delay` of .35–1.75 s; with probability .35 (non-lying only) switch to the other pose; with probability `CREEP = .55` (non-elevated, non-lying, farther than 1.8 m) step .3–.55 m toward the player when the destination is within `LEASH = 3` m of `home` and `canStand(nx, nz, .26)` ignoring its own obstacle; face the player with ±.125 rad jitter (lying cherubs keep their yaw); play `stone-shift-a` or `-b`.
- `update` SHALL return `true` when any cherub moved, and `main.ts` SHALL then set `world.moon.shadow.needsUpdate`.
- Cherubs SHALL NOT capture the player.
### REQ-08 Cherub story hooks
- `relocate(target, player)` SHALL move the last eligible cherub (unobserved, not elevated, not lying, more than 9 m from the player) to `target` and return true; otherwise return false and move nothing. `Story` calls it once (`countBroken`) while the Book is open and being read, with target `{ x: -8.75, y: 0, z: 5.05, look: [-11, 7], pose: 'mourning' }`.
- `faceAll(x, z)` SHALL turn every non-lying cherub toward the point and mark it `acted`. `Story.tableau` calls it with `TABLEAU.cherubsFace`.
- `frozen` SHALL be set true by `Story` when resuming the chapter-3 checkpoint (`story.ts:272`), when the lamp is relit (`story.ts:570`) and at first light (`story.ts:603`), and false by `Story.breakWatch` (`story.ts:647`).
- `reset()` SHALL clear `frozen`, hide the nineteenth plinth, and return every cherub to `origin` with `unseen = 0`, `acted = false`, `observed = true`.
- `showNineteenth(x, z, facing)` SHALL show the plinth cut `ELLIS HALE` / `MMXXVI` with a mourning statue. `main.ts` calls it at `(.05, 15.2, 0)` in the gate ending.
### REQ-09 Observation-rule invariants that apply
- Both modules SHALL use `isObserved` and `sightBlockers` from `src/visibility.ts`; neither SHALL implement its own visibility test.
- Conservative visibility: any padded-bounds corner that is in frustum, not fully hidden by one solid, and revealable by `canReveal` SHALL count as observed. Missing lighting SHALL count as observable.
- Single-solid occlusion: two blockers that each hide half the corners SHALL NOT hide a cherub. The same holds for annex geometry used as cover.
- Floor reflections: the mirrored bounds path SHALL also keep a cherub frozen; the footprint clamp is ±7.7 × ±15.7 m, so reflections in the crypt, tower and side rooms are not modelled.
- Cherub bounds are the current mesh `Box3` (one pose at a time, re-posed on each move). Angels use `observationBounds()` over all morph poses and yaws; that invariant is not required for cherubs because a cherub's pose changes only in the same call that moves it, never while observed.
- A cherub inside 1.1 m SHALL NOT act even when unobserved.
### REQ-10 Interaction with the angels
- `Angel.update` SHALL remain independent of cherubs; cherub obstacles in `obstacles` SHALL affect angel pathing only through `canStand` and `segmentBlocked`.
- `main.ts` SHALL update angels first and cherubs second in the same frame (`main.ts:496-500`).
### REQ-11 Tuning names
- Cherub materials SHALL be named `cherub.stone`, `cherub.mourning`, `cherub.silence`.
- Annex materials SHALL be named `annex.*` (for example `annex.cryptStone`, `annex.towerStone`, `annex.rock`, `annex.carving`) so the inspector can override them.
## Acceptance criteria
- `npm test` passes (existing visibility, illumination, capture and collision tests).
- `npm run build` reports no TypeScript errors.
- In the browser: stand a cherub in view, look away for about 2 s, look back; it has turned toward you and may be up to .55 m closer. It never moves while visible, and never moves when frozen.
- Walking through the crypt and tower shows no seams, and station labels appear for each annex station.
