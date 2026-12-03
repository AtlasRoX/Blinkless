---
inclusion: fileMatch
fileMatchPattern: "src/levels.ts,src/vigil.ts,src/story.ts,src/prologue.ts,src/watchbook.ts,src/annex.ts,src/cherubs.ts,src/tuning.ts,tests/levels.test.ts,tests/vigil.test.ts"
---
# Blinkless — Levels, Story, Vigil, Cherubs & Tuning
Loads when you edit the level, story or tuning files. Story pacing lives in `story.ts`; observation, statues, candles and sound keep their own rules. The story decides *when* things happen, never *whether* something is observed.

## Levels (`src/levels.ts`)
- The nave is y=0. Other walkable areas are `FloorRegion` rectangles in `FLOORS` (crypt stair, undercroft, anchorhold, chamber, tower stair, tower flight, tower landing, gallery). No two overlap in plan, so floor height is a function of `x,z` alone.
- A region's `y` is a number (flat) or `{z0,y0,z1,y1}` (a stair rising along z). Constants: `CRYPT_FLOOR = -3.2`, `GALLERY_FLOOR = 5.5`, landing = `GALLERY_FLOOR/2`, `CRYPT_DOOR`, `TOWER_DOOR`.
- API: `floorAt(x,z)` (0 outside any region; first matching region wins), `onFloors(x,z,r=0)` (inside at least `r` from edges), `placeName(x,z)` (HUD location string).
- Neighbouring regions must overlap by more than a body's width (the player radius used in tests is 0.23) so walking never meets a seam.

## Annex (`src/annex.ts`)
- `buildAnnex(kit: AnnexKit)` builds the watch-house, crypt, anchorhold, 1887 chamber, west tower and churchyard using the chapel's own helpers (`box`, `cylinder`, `line`, `arch`, `add`, `mats`, `weather`, `prop`) so static stone joins the merged batches. Do not create separate per-mesh stone here.
- Exports: positions `BELL`, `BELL_ROPE`, `LETTER`, `LAST_CYLINDER`, `MOVEMENT` (all derived from `CRYPT_FLOOR` / `GALLERY_FLOOR`), `BURIED` (eighteen name/age/year tuples), `inscribe(...)`, type `Annex`.
- If you move a floor in `levels.ts`, re-check these positions.

## Story (`src/story.ts`)
- `Story` class holds `beat: Beat`. Beats in order: arrival, approach, reading, read, gutter, hush, tenebrae (Ch. I); sacristy, restored, return (II); matins, hidden (III); strepitus, carry, lowered, relight, kneel (IV); vigil, dawn, choice, kept, broken (V).
- `StoryHost` is what the game supplies: `tripPower()`, `grace(seconds)`, `beginVigil()`, `endVigil()`. Keep the story dependent on this interface rather than reaching into `main.ts`.
- Player-facing methods include `start`, `resume(powered, hasKey, chapter, oil)`, `interact(id)`, `openBook/turn/closeBook`, `openGate()` (returns `'open-gate' | 'first-light' | 'all-eyes'`), `takeLight`, `crank(dt)`, `lightLamp`, `kneel`, `sign`, `breakWatch`, `ringBell`, `update(dt)`. `StoryUi` is the UI surface (`card`, `objective`, `subtitle`, `note`, `chapterMark`, `book`, `page`).
- Constants: `LAUDS_AT = 75`, `CRANK_SECONDS = 4.5`, `STOPPED_AT = 3*60+17`, `SEPULCHRE_STAND`; `chapelMinutes(secondsRunning)`. Text arrays: `NOTE_TEXT`, `WAKELIN_LETTER`, `LAST_CYLINDER_LINES`.
- After the relight, `STILL` beats (relight..kept) keep the Carved and cherubs still.
- `STORY_TENEBRAE` is imported from `horror.ts`; pacing of awakening stays in `HorrorDirector`.

## Vigil (`src/vigil.ts`)
- `makeVigil(world)` returns `{progress, active, start(eye, at?), stop(), update(dt, camera, eyesClosed, lighting, eye, sound?)}`. Two Veiled each walk a `LINES` path from the rail to arm's length of the kneeling player.
- A Veiled advances `dt * VIGIL_PACE` only while `isObserved(...)` is false (same `sightBlockers` and lighting as angels, so the observation invariants apply). `update` returns the index of a Veiled whose progress reached 1, else -1.
- Constants: `VIGIL_SECONDS = 75`, `VIGIL_PACE = 1/48`. `story.ts` `LAUDS_AT` must equal `VIGIL_SECONDS`.

## Prologue (`src/prologue.ts`)
- `playPrologue({muted, fromGesture})` tells the story once (concurrent calls share one promise); `prologueSeen()` reads `localStorage['blinkless:prologue-seen']` and tolerates storage errors. Content is a `BEATS` array; the angel stage advances only across blinks. Its sound is `PrologueScore` (see audio steering). Beat `lines` are trusted static markup (only `<em>`); never inject user text.
- Requires DOM ids `prologue`, `prologue-skip` and the `.prologue-card`, `.prologue-angel`, `.prologue-progress i` elements; it returns silently if any is missing.

## Watchbook (`src/watchbook.ts`)
- `BOOK: Spread[]` (`{left, right, reversal?}` HTML strings), `SIGNED` (final spread), `CYLINDER_LINES`. Exactly one spread has `reversal: true` (the midpoint reversal). Hands are CSS classes (`uncial`, `monk`, `tudor`, `copper`, `quarry`, `pencil`, `biro`, `printed`). Rule text on the first card must stay consistent with game mechanics (e.g. arm's length, red lamp, gate).

## Cherubs (`src/cherubs.ts`)
- `loadCherubs(scene)` returns an object with `update(dt, camera, eyesClosed, player, lighting, sound?)` (true if any moved), `detail(camera)` (LOD swap), `faceAll(x,z)`, `reset()`, and `frozen`.
- Rules: one move per look-away (`acted`), delay `.35 + rng*1.4`; no move within 1.1 m of the player; beyond `WAKE_RANGE = 15` they stay still; `elevated`/`lying` cherubs never creep; creep only with `CREEP = .55`, step `STEP = [.3, .55]`, within `LEASH = 3` of `home`, and only where `canStand(nx, nz, .26)`. Observation uses `isObserved` with `boundsOf(c)`.
- Poses: `CHERUB_POSES = ['mourning','silence']`. `LOD_DISTANCE = 6` (far uses simplified geometry; same bounds).
- Cherubs are not lethal. Scans are CC BY: keep `ASSET_CREDITS.md` and the in-game credits current.

## Tuning (`src/tuning.ts`)
- This is **appearance tuning, not gameplay constants.** `loadTuning()` fetches `/tuning.json` (written by the inspector at `/inspector/`; missing or invalid -> `emptyTuning()`).
- Materials are matched by `material.name`; `nameMaterials(prefix, materials)` names code-built materials (`prefix.key`). `applyTuning(root, tuning)` / `applyMaterialTuning` set color, emissive, roughness, metalness, normalScale, envMapIntensity, opacity. `readMaterial` snapshots originals. `applyArtTuning` sets CSS filters on `<img>` by path.
- Changing a material's `name` silently breaks saved overrides.

## Tests that enforce this
- `tests/levels.test.ts`: `floorAt` equals 0 at the crypt and tower doors, `CRYPT_FLOOR` at the undercroft, `GALLERY_FLOOR/2` at the landing and `GALLERY_FLOOR` on the gallery; stairs are monotonic with per-step change under 0.05 (0.06 for the tower flight); every doorway sample is on a floor or in the nave with body radius 0.23; `FLOORS.length >= 8`.
- `tests/vigil.test.ts`: `LAUDS_AT === VIGIL_SECONDS`; watching each Veiled half the time leaves progress below 0.85 (`VIGIL_SECONDS*.5*VIGIL_PACE`); favouring one side about 65% lets the other arrive (>= 1); never watching one makes it arrive before 70% of the vigil (`1/VIGIL_PACE < VIGIL_SECONDS*.7`). If you retune pace or duration, keep all four true.
- Run: `node --import tsx --test tests/levels.test.ts tests/vigil.test.ts`.
