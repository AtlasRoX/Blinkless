# Blinkless — Project Overview

**Blinkless** is a first-person browser horror game built with Three.js and TypeScript.
The player enters Saint Orison's abandoned Victorian chapel and discovers two stone angels that move whenever they aren't being watched. Full darkness falls roughly 10 seconds in; the flashlight becomes essential.

Source: https://github.com/AtlasRoX/Blinkless (no public demo deployed yet).

## Core mechanic

An angel freezes whenever **any visible portion** of it is observed: a wing sliver beside a column, a reflection on the damp floor, or a silhouette in front of a lit background all count. Looking away, blinking (Space), or losing light allows the angel to move. An active angel within **1.1 m** captures the player even while it is being watched.

## Stack

| Layer | Technology |
|---|---|
| Game & renderer | Three.js 0.185.1, TypeScript 5 |
| Build | Vite 7, tsx |
| Tests | Node.js built-in test runner |
| Asset generation | fal (Nano Banana 2, Meshy v7, PATINA, ElevenLabs) |
| Asset optimization | glTF Transform, Meshopt, WebP |
| Hosting | Vercel (static, `npm run build` → `dist/`) |

**Production dependency:** `three` only. Everything else is dev tooling. No React, no game server, no runtime LLM.

## Directory layout

```
src/           Gameplay, renderer, world, audio, UI
public/assets/ Optimized models, textures, recordings
assets/source/ Source images and material maps
scripts/       Asset generation, optimization, verification
tests/         Regression tests (Node.js test runner)
inspector/     Dev-only asset inspector (not shipped)
```

## npm scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server on localhost:4187 |
| `npm run build` | Type-check + Vite production build |
| `npm test` | Run all regression tests |
| `npm run check:release` | Credential scan + asset manifest verification |

## Key source files

- `src/visibility.ts` — The central observation rule (frustum + occlusion + lighting + floor reflection)
- `src/angels.ts` — Angel AI (pathfinding, pose management, capture check)
- `src/horror.ts` — Encounter pacing: blackout sequence, fear, angel awakening
- `src/illumination.ts` — Light-aware visibility (`canReveal`)
- `src/navigation.ts` — BFS pathfinding on a 65×65 grid
- `src/world.ts` — Procedural chapel geometry (no scene file)
- `src/cinematic.ts` — Weathering shaders, film finish, particles
- `src/flashlight.ts` — 3D torch mesh + barrel-spill light
- `src/audio.ts` — Web Audio API soundscape with HRTF panning
- `src/power-cabinet.ts` — Procedural electrical cabinet
- `src/menu-dread.ts` — Title screen atmosphere

## Tests

All tests live in `tests/` and run with:
```sh
npm test
# or specifically:
node --import tsx --test tests/*.test.ts
```

Coverage: visibility rules, illumination rules, horror director pacing, angel capture, angel collision separation, navigation, and the full observation contract.
