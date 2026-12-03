# Levels and Vigil — Design
## Module map
```
src/levels.ts ──► src/world.ts (insideFloor → canStand, obstacle y0)
      │      ├──► src/annex.ts (CRYPT_FLOOR, GALLERY_FLOOR, CRYPT_DOOR, TOWER_DOOR)
      │      ├──► src/angels.ts (floorAt for each step)
      │      └──► src/main.ts   (player.y, placeName, teleport)
src/vigil.ts ──► src/visibility.ts (isObserved) ──► src/illumination.ts (canReveal)
      │      └──► src/world.ts (veiledFigures, moveVeiled, moon.shadow, sightBlockers)
src/story.ts (LAUDS_AT, beginVigil, firstLight, breakWatch) ◄──► src/main.ts (host)
src/tuning.ts ──► src/main.ts, src/world.ts (nameMaterials), src/cherubs.ts, src/annex.ts (material names)
src/watchbook.ts ──► src/main.ts (ui.book, SIGNED), src/story.ts (BOOK, CYLINDER_LINES)
```
## `src/levels.ts`
```typescript
export type FloorRegion = { name; x0; x1; z0; z1; y: number | { z0; y0; z1; y1 } };
export const CRYPT_DOOR   = { x0: -6.6, x1: -5.2, z: -16 };
export const CRYPT_FLOOR  = -3.2;
export const TOWER_DOOR   = { x0: -7.4, x1: -6.2, z: 16 };
export const GALLERY_FLOOR = 5.5;        // LANDING = GALLERY_FLOOR / 2
export const FLOORS: FloorRegion[];      // 8 regions
export function onFloors(x, z, r = 0): boolean;
export function floorAt(x, z): number;
export function placeName(x, z): string;
```
- Regions do not overlap in plan, so `floorAt` needs no y input. Neighbours overlap by more than a body's width so no seam exists; where they overlap the earlier region wins.
- `inside(f, x, z, r)` is strict on all four edges and shrinks the rectangle by `r`. `floorAt` calls it with `r = 0`.
- Ramps use `t = clamp((z - z0) / (z1 - z0), 0, 1)`. The crypt stair descends as z falls (`z0 = -16.3` to `z1 = -21.3`). The tower stair rises as z grows; the tower flight ramps back toward the gallery (`z0 = 20.8` to `z1 = 17.4`).
- Walls decide where doors are: `src/world.ts` `box(..., solid = true)` pushes an `Obstacle`, adding `y0` when the wall starts below -0.5 m so crypt walls do not block nave-level movement (`world.ts:91-92`).
## `src/vigil.ts`
```typescript
export const VIGIL_SECONDS = 75;
export const VIGIL_PACE = 1 / 48;        // share of its line per unwatched second
const LINES = [ {from:(-3.4,0,-9.2), to:(.72,0,-10.62)}, {from:(6.35,0,-10.85), to:(2.68,0,-10.6)} ];
export function makeVigil(world): { progress: number[]; active: boolean; start; stop; update };
```
Per-frame `update` flow for each figure in `world.veiledFigures`:
```
box ← Box3.setFromObject(figure)
if isObserved(camera, box, eyesClosed, sightBlockers, lighting): stopScrape(60+i); skip
progress[i] ← min(1, progress[i] + dt * VIGIL_PACE)
place(i, eye): lerp along LINES[i], yaw = atan2(-(eye.z - z), eye.x - x), world.moveVeiled(...)
scrape every 1.5 s; moon shadow refresh every 0.35 s while any Veiled moved
return findIndex(progress >= 1)
```
- A Veiled needs 48 unwatched seconds to arrive. The vigil lasts 75 s, so the player must hold each Veiled's watch for more than 36% of the time (75 − 48 = 27 s of allowed unwatched time per figure).
- `place` uses the `eye` argument only for facing. `main.ts` passes `KNEEL_EYE` to `start` and `camera.position` to `update`.
- `start` does not reset `nextScrape` or `shadowClock`; `stop` leaves `progress` and figure positions as they are.
### Wiring in `src/main.ts`
| Event | Code path |
|---|---|
| World loaded | `vigil = makeVigil(world)` (`main.ts:612`) |
| Story begins Lauds | `host.beginVigil()` → `kneelAtRail(); vigil.start(KNEEL_EYE); checkpoint.chapter4 = max(.., 3)` (`main.ts:618`) |
| Each frame | `vigil.active && mode === 'playing'` → `vigil.update(...)`; `>= 0` → `caughtByVeiled` (`main.ts:502`) |
| First light | `Story.firstLight` → `host.endVigil()` → `vigil.stop()` |
| Reset / restart | `vigil?.stop()` in the reset path (`main.ts:249`) |
| Stand up | 0.45 s of move input while kneeling → `standUp()`; beat `'vigil'` → `story.breakWatch()` (`main.ts:449`) |
| Dev | `getVigil`, `advanceVigil(seconds)` → `Story.advanceVigil` adds to `vigilClock` only in beat `'vigil'` |
`Story.update` drives `vigilClock` and `setDawn(min(1, t / LAUDS_AT))`, and calls `firstLight()` at `t >= LAUDS_AT`. The 75 in `LAUDS_AT` (`story.ts:82`) and `VIGIL_SECONDS` are separate constants; `tests/vigil.test.ts` asserts they match.
### Observation invariants
- Visibility is delegated to `isObserved`: frustum test on the 0.035-padded box, then single-solid `fullyHidden`, then `canReveal`, then the mirrored floor-reflection path. Unknown lighting is treated as visible.
- The Veiled box is the figure's current mesh bounds. The mesh is a single static figure moved by position and yaw, not a morphing angel, so `observationBounds()` (all poses at all yaws) is not needed here.
- While the vigil runs the angels are inactive (`Story` sets `angel.active = false`), so only the Veiled move.
## `src/tuning.ts`
```typescript
export type MaterialTuning = Partial<{ color; emissive; emissiveIntensity; roughness; metalness; normalScale; envMapIntensity; opacity }>;
export type ArtTuning = Partial<{ brightness; contrast; saturate; hue; opacity }>;
export type Tuning = { materials: Record<string, MaterialTuning>; art: Record<string, ArtTuning> };
loadTuning(), emptyTuning(), nameMaterials(prefix, mats), readMaterial(m), applyMaterialTuning(m, t),
applyTuning(root, tuning), artFilter(t), applyArtTuning(tuning, root = document)
```
- Source of truth is `public/tuning.json`, written by the inspector (`inspector/tune.ts`). The game never writes it.
- Names are the join key. Code-built materials are named through `nameMaterials('world' | 'sanctuary', …)` in `world.ts`, and by literal `name:` in `annex.ts` (`annex.*`) and `cherubs.ts` (`cherub.stone`, `cherub.mourning`, `cherub.silence`). GLB materials keep their file names.
- `applyArtTuning` keys on `decodeURI(new URL(img.src, location.href).pathname)` and writes `style.filter` and `style.opacity`; it needs a DOM.
- Tuning touches material uniforms only. Changing a material's `onBeforeCompile` patch or `customProgramCacheKey` is outside this module.
## `src/watchbook.ts`
```typescript
export type Spread = { left: string; right: string; reversal?: boolean };
export const BOOK: Spread[];            // 4 spreads, index 3 has reversal: true
export const CYLINDER_LINES: string[];  // 8 captions
export const SIGNED: Spread;            // ending A
```
- Content is HTML strings built with a local `entry(date, hand, body, signed?)` helper; hands are CSS classes (`uncial`, `monk`, `tudor`, `copper`, `quarry`, `pencil`, `biro`, `printed`).
- `main.ts` writes it with `innerHTML`. Strings are static literals in the source, not user input.
- Rule 8 of the printed rules card reads "Count the little mourners once. Never twice." and connects to `Cherubs.relocate` (see the `annex-and-cherubs` spec).
## Testing notes
- `tests/levels.test.ts` and `tests/vigil.test.ts` run headless. `levels.ts` has no dependencies. `vigil.test.ts` imports only the constants `VIGIL_PACE`, `VIGIL_SECONDS` and `LAUDS_AT`; it never calls `makeVigil`. Importing `vigil.ts` still loads `world.ts` at runtime, because `sightBlockers` is a value import.
- Not covered by any test: `makeVigil` behaviour, `placeName`, the `onFloors` radius edge cases, `src/tuning.ts`, `src/watchbook.ts`.
