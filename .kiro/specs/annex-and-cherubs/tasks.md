# Annex and Cherubs — Tasks
## Task 1: Confirm the observation rules these modules rely on
- [ ] Run `node --import tsx --test tests/visibility.test.ts tests/illumination.test.ts tests/rules.test.ts` and confirm all pass.
- [ ] Confirm `'separate blockers covering the corners cannot conceal a visible central gap'` (single-solid rule, REQ-09) passes.
- [ ] Confirm `'a navigation collider must not masquerade as opaque stone'` passes (annex colliders pushed directly to `obstacles`, REQ-03).
- [ ] Confirm `'a wall hiding both the statue and the floor reflection permits movement'` and `'a visible floor reflection also freezes an angel'` pass.
## Task 2: Annex build and stations (no tests exist)
- [ ] Manually verify in the browser that stations with ids `photo`, `cards`, `jar`, `portrait`, `letter`, `cylinder`, `bell`, `movement` show their labels (REQ-02).
- [ ] Manually verify the bell: pull the sally, confirm the swing lasts about 6 s and the rope returns to rest (REQ-05).
- [ ] Add regression test: `BURIED.length === 18` and every entry is `[string, number, number]` (REQ-04); this needs `annex.ts` to import headless, so first confirm `import { BURIED } from '../src/annex'` loads under `tsx` without a DOM, and if not, record it.
- [ ] Add regression test: `BELL`, `BELL_ROPE`, `LETTER`, `LAST_CYLINDER` and `MOVEMENT` heights are consistent with `CRYPT_FLOOR` / `GALLERY_FLOOR` (for example `LETTER.y === CRYPT_FLOOR + 1.38`).
- [ ] Add regression test: `buildAnnex` with a stub `AnnexKit` and a minimal `document` shim returns the eight station ids and a `toll()` that sets the bell swinging on the next `update`.
## Task 3: Navigation versus sight in the annex
- [ ] Add regression test: a crypt wall built through the world's `box(..., solid = true)` adds an obstacle with `y0` below -0.5 and does not block a nave-level `segmentBlocked` query (REQ-03).
- [ ] Add regression test: the clock movement and the chamber rock-wall obstacles do not appear in `sightBlockers` (an observer behind them still observes a statue).
- [ ] Manually verify an angel and a cherub are visible through the tower rail and the anchorhold squint, and hidden behind a solid crypt wall.
## Task 4: Annex runtime behaviour (no tests exist)
- [ ] Add regression test: `annex.villageLights(f)` clamps `f` outside `[0, 1]` and sets the draw range to `round(f * 46)`.
- [ ] Add regression test: `annex.procession(-1)` hides lanterns and zeroes `porchLight`; `procession(1)` sets it to 3.2.
- [ ] Add regression test: `annex.standAtGate(true)` shows held lanterns and `villagersHere` is true; `warm(false)` does not hide them while villagers are present.
- [ ] Manually verify `setSkyLight` and `warm(true/false)` run during load with no shader-compile hitch on first entry to the crypt or tower.
## Task 5: Cherub movement rules (no tests exist)
- [ ] Add regression test: an observed cherub does not change position, pose or yaw across many `update` calls (REQ-07).
- [ ] Add regression test: a cherub unobserved for longer than its `delay` makes exactly one move per look-away; a second `update` without re-observation does not move it again.
- [ ] Add regression test: a cherub within 1.1 m of the player never acts while unobserved, and one beyond `WAKE_RANGE` never acts.
- [ ] Add regression test: `elevated` and `lying` cherubs never change position; `lying` cherubs never change pose.
- [ ] Add regression test: a creep step never ends farther than `LEASH` from `home` and never on a tile `canStand(x, z, .26)` rejects.
- [ ] Add regression test: `frozen = true` makes `update` return `false` and leaves every cherub unchanged, seen or unseen.
- [ ] Add regression test: `update` returns `true` when a cherub moved (the shadow refresh signal used by `main.ts`).
- [ ] These need `loadCherubs` to run without a DOM or GLB loader; first decide whether to stub `GLTFLoader` and `document`, or extract the move rule into a pure function. Do not change code under this spec without approval.
## Task 6: Cherub observation invariants (no tests exist)
- [ ] Add regression test: a cherub partly visible beside a column counts as observed and stays frozen (conservative rule, REQ-09).
- [ ] Add regression test: two side-by-side blockers that each cover half the cherub's corners do not release it (single-solid rule).
- [ ] Add regression test: with `lighting` undefined a cherub in the frustum stays frozen; with defined lighting and no light or ambient it is released (fail-closed).
- [ ] Add regression test: `eyesClosed = true` releases a cherub that would otherwise be observed.
- [ ] Add regression test: a cherub whose floor reflection is visible stays frozen when `camera.userData.reflectionEnabled` is set.
## Task 7: Cherub story hooks (no tests exist)
- [ ] Add regression test: `relocate` returns `false` and moves nothing when every candidate is observed, elevated, lying or within 9 m of the player; returns `true` and moves the last eligible cherub to the target otherwise.
- [ ] Add regression test: `faceAll(x, z)` turns non-lying cherubs toward the point and leaves lying ones alone.
- [ ] Add regression test: `reset()` clears `frozen`, restores each `origin`, and sets `observed = true`.
- [ ] Manually verify: open the Book in the archive, close it; a cherub stands at about `(-8.75, 5.05)` that was not there before (`countBroken`).
- [ ] Manually verify: stand during the vigil and confirm cherubs move again after `breakWatch`; at first light confirm they stop.
## Task 8: Cherub placement data
- [ ] Add regression test: `CHERUB_POSES` is `['mourning', 'silence']` and all `PLACEMENTS` poses belong to it (needs `PLACEMENTS` exported or a headless load).
- [ ] Add regression test: no two floor cherubs start within 0.5 m of each other, and none start on an obstacle that `canStand` rejects.
- [ ] Confirm the placement count (19) against `STORY.md` (18 buried plus the nineteenth plinth for Ellis) and record the intended relationship in `design.md` if the document says otherwise.
## Task 9: Release check
- [ ] `npm test` — all tests pass.
- [ ] `npm run build` — zero TypeScript errors.
- [ ] `npm run check:release` — no credential patterns, manifest lists `cherub-mourning.glb` and `cherub-silence.glb`.
- [ ] Confirm `ASSET_CREDITS.md` still credits the two cherub scans (CC BY).
