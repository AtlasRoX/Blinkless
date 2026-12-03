# How Blinkless uses Kiro

Blinkless keeps its Kiro setup in `.kiro/`. That folder has **7 specs**, **8 steering files**, **5 hooks**, and an empty MCP config. This document describes each piece and the code it points at. Every function, constant and test named below exists in the repository.

```
.kiro/
├── specs/       7 features, each with requirements.md, design.md, tasks.md
├── steering/    8 rule files loaded into the agent's context
├── hooks/       5 automations that run on save, create, or session start
└── settings/    mcp.json (no MCP servers)
```

---

## 1. Specs: requirements, then design, then tasks

Each spec has three files:
- `requirements.md` holds numbered requirements and WHEN/THEN/SHALL acceptance criteria.
- `design.md` describes the modules, data flow and constants.
- `tasks.md` is a checklist. Each item either runs a named regression test or adds a missing one.

| Spec | What it specifies | Main code | Tests that enforce it |
|---|---|---|---|
| `visibility-system` | REQ-V01–V08: the conservative rule, the frustum check, single-solid occlusion, the darkness rule, floor reflection, observation bounds, proposed-step visibility, no frame-timing dependency | `src/visibility.ts`, `src/illumination.ts` | `tests/visibility.test.ts`, `tests/illumination.test.ts`, `tests/rules.test.ts` |
| `encounter-arc` | REQ-01–07: arrival, blackout sequence, power restoration, key and gate escape, checkpoint, pause, completion | `src/horror.ts`, `src/main.ts` | `tests/horror.test.ts` |
| `second-angel-escalation` | REQ-SA01–SA08: awakening, start position, routing, angel-to-angel collision, pose escalation, spatial audio, two-sightline dilemma, speed and reach | `src/angels.ts`, `src/navigation.ts`, `src/horror.ts` | `tests/angel-collision.test.ts`, `tests/angel-capture.test.ts`, `tests/horror.test.ts` |
| `levels-and-vigil` | REQ-01–11: floor height as a pure function of (x, z), seamless stairs, passable doorways, the location line, the Veiled vigil and its fairness, tuning overrides, the Book of the Watch | `src/levels.ts`, `src/vigil.ts`, `src/tuning.ts`, `src/watchbook.ts` | `tests/levels.test.ts`, `tests/vigil.test.ts` |
| `annex-and-cherubs` | REQ-01–11: annex build and stations, navigation colliders kept separate from sight blockers, cherub catalogue, cherubs moving only while unobserved, story hooks | `src/annex.ts`, `src/cherubs.ts` | none yet (see the spec's tasks) |
| `prologue-and-story` | REQ-PS01–PS11: prologue plays once, replay, sound gate, story told between blinks, final card, skipping, title screen, menu → prologue → chapel sequencing, chapters, checkpoint resume | `src/prologue.ts`, `src/story.ts`, `src/menu-dread.ts`, `src/menu-ambience.ts` | partly, via the `STORY_TENEBRAE` tests in `tests/horror.test.ts` |
| `adaptive-audio` | REQ-AA01–AA09: director state drives the mix, heartbeat, fear mix, blackout mix, music beds, recordings with synthesized fallback, spatial cues, lifecycle, prologue score | `src/audio.ts`, `src/score.ts`, `src/prologue-score.ts`, `src/recordings.ts` | none yet; audio is verified by hand |

### How a spec maps onto the code

Here is `visibility-system` REQ-V03 (single-solid occlusion) as an example. The spec requires that two blockers which each cover half the angel cannot hide it. `src/visibility.ts` implements this in one line:

```ts
function fullyHidden(from, points, solids) {
  return solids.some(solid => !solid.containsPoint(from) && points.every(p => crossesSolid(from, p, solid)));
}
```

The rule is `some` solid that covers `every` corner. Several solids covering the corners between them never count. The spec's tasks point at the test that holds this in place: `separate blockers covering the corners cannot conceal a visible central gap` in `tests/visibility.test.ts`.

The `encounter-arc` blackout requirement works the same way. It maps onto `OPENING_TIMING = { angelWake: 2.5, warningAt: 7, snuffAt: 8, darkAt: 10, flashlightGrace: 1.3 }` in `src/horror.ts`. `HorrorDirector.update()` compares the phase boundaries against an absolute `openingClock` rather than summing deltas. The test `blackout timing is consistent across frame rates and recognition or power states` checks this.

---

## 2. Steering: project rules the agent always follows

Steering files are Markdown with front matter. Files with no front matter load in every session. Files with `inclusion: fileMatch` load only while a matching file is open or being edited, which keeps the context small.

| File | Loads | What it gives the agent |
|---|---|---|
| `project-overview.md` | always | the game, the stack (Three.js 0.185.1, TypeScript 5, Vite 7), directory layout, npm scripts, key source files |
| `coding-standards.md` | always | strict TypeScript, named exports, Three.js hot-path rules (no per-frame allocations, `MathUtils.damp`, `customProgramCacheKey`), the five observation invariants, horror director rules, `node:test` only, no secrets in the bundle |
| `visibility-rules.md` | `src/visibility.ts`, `src/illumination.ts`, `src/angels.ts` and their tests | the `isObserved()` contract, single-solid occlusion, fail-closed lighting, floor reflection, conservative bounds |
| `asset-pipeline.md` | `scripts/**`, `ASSET_MANIFEST.json` | asset generation, Meshopt and WebP optimization, manifest regeneration |
| `audio-and-score.md` | the audio, score and recordings source files plus the ElevenLabs and wax-cylinder scripts | `Soundscape`, `Score`, `PrologueScore`, `MenuAmbience`, HRTF routing, unlocking audio on a user gesture, synthesized fallbacks |
| `levels-and-story.md` | levels, vigil, story, prologue, watchbook, annex, cherubs, tuning and their tests | `FLOORS`, `floorAt`/`onFloors`/`placeName`, story beats and `StoryHost`, the vigil constants |
| `rendering-and-performance.md` | world, cinematic, lightpool, lod, merge, flashlight, hands, power-cabinet, main | composer chain, High and Performance quality, `adaptResolution`, light pooling, LOD, geometry merging, the shader patch cache key |
| `testing-and-release.md` | every file in `tests/` and the release, verify, smoke, benchmark and walkthrough scripts | what each test file covers, the release checklist, Windows notes |

The always-loaded `coding-standards.md` holds the rules the agent must never break. The code shows each one:

1. **Conservative wins every ambiguity.** `isObserved()` is documented as *"uncertainty freezes the angel, never releases it"*, and the bounds are padded by `.035` before testing.
2. **A single solid must fully occlude the angel.** This is `fullyHidden()`, shown above.
3. **Lighting is fail-closed.** In `canReveal()` in `src/illumination.ts`: `if(!lighting||lighting.ambient)return true;`
4. **Floor reflections count.** `isObserved()` mirrors the bounds about `reflectionHeight = .006` whenever `camera.userData.reflectionEnabled` is set.
5. **Bounds cover every pose at every yaw.** The test `bounds include every morph pose and any facing direction` checks this.

---

## 3. Hooks: automation in the editor

| Hook | Trigger | Matcher | Action |
|---|---|---|---|
| **Session Orientation** | `SessionStart` | — | Agent prompt. It briefs the agent on the core rule (`isObserved()`), `HorrorDirector`, `Angel.update()`, the build and release flow, and the rules it must never break (`fullyHidden()`, `canReveal()`). |
| **Run Tests on Source Save** | `PostFileSave` | `src/*.ts`, `tests/*.ts` | Command: `node --import tsx --test tests/*.test.ts` |
| **Visibility Invariant Guard** | `PostFileSave` | `src/(visibility\|illumination\|angels).ts` | Agent prompt. It makes the agent re-check the conservative rule, the `solids.some(... points.every(...))` occlusion, and the observation bounds, then run the three observation test files. |
| **Regenerate Asset Manifest** | `PostFileSave` | `public/assets/**` | Command: `node scripts/asset-manifest.mjs` |
| **Release Check After Build** | `PostFileCreate` | `dist/**` | Command: `node scripts/check-release.mjs` (credential scan and asset manifest verification) |

Together these hooks run three checks:
- **On every save:** the full regression suite runs.
- **On saving an observation file:** the agent re-reads the invariants before going on.
- **After every build:** the release scan runs before anything ships.

---

## 4. The regression suite

`npm test` runs `node --import tsx --test tests/*.test.ts`. The 8 test files are:
- `angel-capture.test.ts`
- `angel-collision.test.ts`
- `horror.test.ts`
- `illumination.test.ts`
- `levels.test.ts`
- `rules.test.ts`
- `vigil.test.ts`
- `visibility.test.ts`

The test names state the rules themselves. Examples:

- `a wing sliver beside a column freezes the entire angel`
- `a lit floor reflection still freezes a statue outside the direct view`
- `twilight, restored ambient light, and unknown lighting keep the conservative rule`
- `close contact is lethal even when the angel is illuminated and watched, without moving it`
- `a large step cannot tunnel through another angel even if its endpoint is clear`
- `candles extinguish from the altar to the entrance and never relight mid-wave`
- `the vigil is fair: balanced eyes reach Lauds, a favoured side does not save the other`

Each one is listed under a task in the spec that requires it.

---

## 5. MCP

`.kiro/settings/mcp.json` defines no servers (`{ "mcpServers": {} }`). The game needs no external tools at run time or during development. Its only production dependency is `three`.

---

## Known gaps in the Kiro setup

These come from comparing `.kiro/` with the code:

- **Shell commands:** the command hooks pipe through `tail` and `head`. PowerShell has neither, so on Windows they need `Select-Object -Last N` and `Select-Object -First N`.
- **Stale session prompt:** the Session Orientation prompt says "6 test files" and lists 3 specs. The repository now has 8 test files and 7 specs.
- **Untested modules:** no test imports `src/annex.ts` or `src/cherubs.ts`.
- **Shallow vigil test:** `tests/vigil.test.ts` checks the vigil constants but never calls `makeVigil`.
