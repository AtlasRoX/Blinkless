# Annex and Cherubs — Design
## Module map
```
src/levels.ts ──► src/annex.ts ◄── src/world.ts (buildAnnex(kit), annex.update, stations)
                      │                 │
                      │                 ├─ obstacles[] (navigation) ─► canStand, segmentBlocked, pathfind
                      │                 └─ sightBlockers[] (opaque)  ─► isObserved
src/cherubs.ts ──► isObserved(camera, bounds, eyesClosed, sightBlockers, lighting)
      │        └──► canStand, obstacles (floor cherubs register one)
src/main.ts: loadCherubs → Story.cherubs; per frame angels → cherubs.update → shadow refresh; cherubs.detail
src/story.ts: relocate, faceAll, frozen, reset hooks
```
## `src/annex.ts`
### Build contract
```typescript
export type AnnexKit = { scene; rng; obstacles; box; cylinder; line; arch; add; mats; weather; prop };
export async function buildAnnex(kit: AnnexKit): Promise<Annex>;
export function inscribe(scene, text, w, h, x, y, z, ry, size?): Mesh;   // carved-text plane
export const BURIED, BELL, BELL_ROPE, LETTER, LAST_CYLINDER, MOVEMENT;
```
- The annex reuses the chapel's helpers so its static stone joins the merged batches. `world.ts` also imports `inscribe` for use in the chapel.
- Dim underground and tower interiors use `dim(material, k, name, weather)`, which clones a material, names it, and attaches a 1×1 `aoMap` of constant `k` (`.3` crypt, `.25` rock, `.45` tower). Lamps and torches still light fully.
### Regions
| Region | Contents | Source of geometry bounds |
|---|---|---|
| Watch-house | cot (`obstacles.push` 0.8 m high), table, primus stove, kettle, mug, jam jar with `jarLight`, photograph, eleven cards, shelf, calendar | `cx = -12.95, cz = -8.55`, table `tx = -9.15, tz = -3.95` |
| Archive portrait | Constance Ashcombe plate, station `portrait` | `(-13.56, 1.62, 5.75)` |
| Crypt stair | sixteen steps, `CRYPT_DOOR`-wide, vault falls with it | `steps = 16`, `rise = -F / steps`, `run = 5 / steps` |
| Undercroft | barrel vault on ribs, two tomb chests, small altar, pit props | `x -7.4..0.6, z -26.2..-20.8` |
| Anchorhold | cell, squint toward the chamber, tally marks, letter on ledge | `x -7.4..-5.45, z -28.6..-26.2`, squint `z = -27.42` |
| Chamber (1887) | rock walls from layered noise, four empty plinths, fissure `PointLight`, last cylinder | `x -5.15..2.6, z -31.6..-26.2` |
| West tower | stair hall, gallery, belfry, bell, sally, rope, clock movement and wheels | `tz0 = 16.25, tz1 = 22, tx0 = -7.4, tx1 = 4.6, top = 13.6` |
| Churchyard | porch floor, turf, slope, eighteen headstones | `slope(z)` helper |
| Hollowcombe | village `Points` (46 windows), lantern procession, `porchLight` | far below the hill |
### Navigation versus sight
- `kit.box(…, solid = true)` pushes both an `Obstacle` and, when `ry === 0`, an inset sight blocker (`expandByScalar(-.005)`), so crypt and tower walls hide angels and cherubs.
- Direct `kit.obstacles.push` entries (cot, chamber rock walls with `y0: F`, tower rail, clock movement) block walking only. Per the rule `'a navigation collider must not masquerade as opaque stone'`, they do not release a statue.
- Floors for walking come from `onFloors` in `src/levels.ts`, so `canStand` accepts crypt and tower points.
### Runtime API
```typescript
annex.update(time, powered, dt, dawn = 0, flash = 0)  // sky uniforms, bell swing, wheels, jar flicker, porch flicker
annex.toll()                                          // one toll: ringing = 0
annex.villageLights(f)                                // setDrawRange(0, round(clamp(f) * 46))
annex.procession(f)                                   // lanterns 0..1, f < 0 hides; porchLight smoothstep(.75, 1) * 3.2
annex.standAtGate(on)                                 // villagers' held lanterns; on → procession(1)
annex.warm(on)                                        // load-time warm render; hides again unless villagers
annex.skyCube / annex.setSkyLight(texture)            // PMREM of the sky cube applied to outdoor materials
```
Wiring: `Story` calls `toll()` at the passing-bell cue, `villageLights((bellClock − 28) / 40)`, `procession(t / LAUDS_AT)` during the vigil when the bell was rung, and `standAtGate(true)` at first light. `main.ts` calls `setSkyLight` and `warm(true)` / `warm(false)` around the load-time shader compile.
## `src/cherubs.ts`
### Data
```typescript
export const CHERUB_POSES = ['mourning', 'silence'] as const;
type Placement = { x; y; z; look: [x, z]; pose; scale?; lying?; elevated? };
const PLACEMENTS: Placement[];        // 19 entries
const LEASH = 3, CREEP = .55, STEP = [.3, .55], WAKE_RANGE = 15, LOD_DISTANCE = 6;
```
Each runtime `Cherub` holds: `mesh`, `place`, `origin`, `pose`, `yaw`, `home`, optional `obstacle`, `unseen`, `delay`, `acted`, `observed`.
- RNG is a local seeded LCG (`s = 4111`), so placement jitter and move choices repeat per page load.
- The internal `pose()` helper sets geometry, material, scale, rotation (lying: `Math.PI / 2` on z), positions the mesh so its lowest point sits at `place.y` (lying: −.04 m) and keeps the obstacle in sync.
### Per-frame `update`
```
if frozen → return false
for each cherub:
  dist ← hypot(player − mesh)
  if dist > WAKE_RANGE → observed = false; continue
  observed ← isObserved(camera, Box3.setFromObject(mesh), eyesClosed, sightBlockers, lighting)
  if observed → unseen = 0; acted = false; continue
  unseen += dt
  if acted or unseen < delay or dist < 1.1 → continue
  acted = true; delay ← .35 + rng * 1.4
  maybe change pose (p = .35, not lying); maybe creep (CREEP, not elevated/lying, dist > 1.8)
  re-pose facing the player ± jitter; play stone-shift clip; moved = true
return moved
```
- A cherub only moves in the frame it is unobserved, so a pose change or step is never rendered while visible. Observation is evaluated on the pre-move bounds; the move itself is not swept (unlike `Angel.update`, which checks the swept union of both poses). Cherubs have a 1.1 m minimum distance and no capture, so this does not affect lethality.
- Creep ignores the cherub's own obstacle by moving it to `1e6` during the test, then restores it.
### Story hooks
| Method | Caller | Effect |
|---|---|---|
| `relocate(target, player)` | `Story.update` while the Book is open and being read | picks the last free cherub (unobserved, floor, standing, >9 m away) and moves it; one-shot via `countBroken` |
| `faceAll(x, z)` | `Story.tableau` | turns all standing cherubs toward `TABLEAU.cherubsFace` |
| `frozen` | `Story` checkpoint / relight / first light / `breakWatch` | halts `update` |
| `reset()` | `main.ts` reset path | returns to `origin`, clears `frozen`, hides nineteenth plinth |
| `showNineteenth(x, z, facing)` | `main.ts` gate ending | shows the plinth for Ellis Hale |
| `detail(camera)` | `main.ts` render step | swaps full/simplified geometry |
## Observation invariants
Defined in `src/visibility.ts` and `.kiro/steering/visibility-rules.md`; both modules depend on them.
1. **Conservative wins.** `isObserved` pads bounds by .035 and treats frustum + not-fully-hidden + `canReveal` as seen. A cherub partly visible stays frozen.
2. **Single-solid occlusion.** `fullyHidden` requires one solid to cover every corner. Two annex walls that each hide half a cherub do not hide it. Annex geometry built with `kit.box(…, solid = true)` can act as that single solid; geometry pushed directly to `obstacles` cannot.
3. **Fail-closed lighting.** `canReveal` returns true for undefined lighting. In the crypt and tower, a cherub in darkness is released only when `lighting` is defined and no light or ambient reveals it.
4. **Floor reflection.** `isObserved` mirrors bounds about `y = .006`. The reflection footprint is clamped to ±7.7 × ±15.7 m, so only the nave floor produces reflections.
5. **Bounds.** Angels use `observationBounds()` for all poses and yaws. Cherubs use `Box3.setFromObject(mesh)` of their current pose, because a cherub changes pose only in the frame it is unobserved.
Cherub obstacles add to `obstacles` and so also affect angel pathing and `canStand` (`world.ts:32-35`). Angel `update` runs before `cherubs.update` in `main.ts`.
## Testing notes
- No test imports `src/annex.ts` or `src/cherubs.ts`. Both create canvases (`document.createElement('canvas')`) and cherubs load GLBs with `GLTFLoader`, so they cannot run headless as written.
- Headless regression coverage is feasible only for pure helpers extracted from them, or via stubs of `document` and `GLTFLoader`. This spec does not require that refactor; it records the gap.
- Existing tests that guard the rules these modules rely on: `tests/visibility.test.ts` (conservative visibility, single-solid rule, collider vs stone), `tests/illumination.test.ts`, `tests/rules.test.ts` (floor layout, reflection, low cover).
