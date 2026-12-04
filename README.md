<div align="center">

![Blinkless](docs/media/banner.jpg)

# Blinkless

**The statues only move when you stop looking.**

A first-person horror game that plays in the browser.

[![Three.js](https://img.shields.io/badge/Three.js-0.185.1-black?logo=threedotjs)](https://threejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-7-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![Tests](https://img.shields.io/badge/tests-61%20passing-2ea44f)](#verify-and-deploy)
[![Made with Kiro](https://img.shields.io/badge/Made%20with-Kiro-8a5cf6)](https://kiro.dev)
[![Kiroween 2026](https://img.shields.io/badge/Kiroween-2026-f97316)](https://kiroween.devpost.com)

</div>

> Desktop keyboard and mouse required. Headphones recommended.
> Contains sudden darkness, threatening imagery and jump scares.

## Contents

1. [About](#about)
2. [How to play](#how-to-play)
3. [The night](#the-night)
4. [Quick start](#quick-start)
5. [How it is built](#how-it-is-built)
6. [Built with Kiro](#built-with-kiro)
7. [Verify and deploy](#verify-and-deploy)
8. [Project map](#project-map)
9. [Assets and credits](#assets-and-credits)

## About

Ellis Hale comes to Saint Orison's Chapel on the night of 17 April 2026, looking for a grandfather they have not seen in years. Ambrose Hale is kneeling dead at the communion rail under a red lamp. The lamp is going out, and the stone figures that watched over him will not stay still once it does.

The night runs through the old hours of prayer, from Compline to Lauds, in five chapters. It has four endings, and what you do decides which one you reach. A short narrated prologue plays first, every time the page loads.

![Carrying the Sepulchre light through the nave.](docs/media/lantern.jpg)

## How to play

### The rules

- **Watched, they freeze.** A statue cannot move while any part of it can be seen: a wing beside a column, or its reflection in the damp floor.
- **Blinking is looking away.** Your eyes must close now and then, and blinking gives them a moment.
- **An eye in the dark sees nothing.** In darkness you need light to see them: the flashlight, the candles, or the lantern you carry later.
- **Let none come within an arm's length.** A statue that reaches you takes you, even while you watch it. Walls and solid cover block contact.

Stone scrapes are positional, your breathing strains, and a heartbeat starts once you have seen a statue change.

![The chapel relit, its statues stopped where they stand.](docs/media/relit.jpg)

### Controls

| Control | Action |
| --- | --- |
| WASD / arrow keys | Walk |
| Mouse | Look |
| Shift | Run |
| E | Interact; hold where indicated |
| Space | Blink |
| F | Draw or toggle the flashlight |
| Escape | Pause and release the mouse |
| H | Hide the interface |
| V | Fullscreen |

During the prologue, **Space** moves to the next card and **Escape** skips it.

The pause menu has sensitivity, automatic blinking, sound, and High or Performance rendering. Performance mode lowers the resolution and turns off the floor reflection and bloom.

## The night

| Chapter | Hour | What happens |
| --- | --- | --- |
| I | Compline | The gate slams behind you. You read the note in Ambrose's hand, the lamp dies, and the candles go out from the altar to the door. |
| II | Tenebrae | In the dark you restore the power in the sacristy. You are not alone on the way back. |
| III | Matins | In the archive you find two keys, the Book of the Watch, and Ashcombe's voice on a wax cylinder from 1889. |
| IV | Strepitus | You take the light hidden behind the altar. One crash, and everything moves at once. You lower the red lamp, light it from the flame that never went out, and the candles return. |
| V | Lauds | You kneel at the rail and keep watch until first light, against the two figures the lamp cannot hold. |

![First light through the rose window.](docs/media/dawn.jpg)

### The rest of the chapel

- **Watch-house:** where the watchmen slept.
- **Crypt:** down a stair from the sanctuary, it holds Orison's anchorhold. Its squint, a narrow slit in the wall, looks onto the chamber that was opened in 1887.
- **Tower:** a stair climbs to the ringing gallery, which holds the passing bell and looks down the whole nave.
- **Churchyard:** beyond the gate.

Some of what you find there leads to an ending you will not reach by the main path. The full story design is in [STORY.md](STORY.md).

![From the tower: the village below the hill.](docs/media/village.jpg)

## Quick start

Requires Node.js 22 or later.

```sh
npm ci
npm run dev
```

Open [127.0.0.1:4187](http://127.0.0.1:4187/). All assets and fonts are bundled. No API key is needed to install, build or play.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Dev server on port 4187 |
| `npm run build` | Type-check, then production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run all regression tests |
| `npm run check:release` | Credential scan, asset manifest and bundle checks |

![First light through the rose window.](docs/media/dawn.jpg)

## How it is built

The game is client-side TypeScript on **Three.js 0.185.1** and **Vite 7**. `three` is the only production dependency. There is no game server and no live generation or AI request while you play.

### Systems

| System | What it does | Source |
| --- | --- | --- |
| World | Stone architecture built in code and merged by material, with optimized GLB scans and props for sculptural detail | `src/world.ts`, `src/levels.ts`, `src/annex.ts` |
| Observation | Decides whether a statue is seen: camera frustum, opaque cover, floor reflections and the lights that reveal it | `src/visibility.ts`, `src/illumination.ts` |
| Statues | Pathfinding on a grid, pose changes, swept movement, capture check | `src/angels.ts`, `src/navigation.ts`, `src/cherubs.ts` |
| Pacing | Blackout sequence, fear, awakening of the second statue | `src/horror.ts` |
| Story | Chapter director and the final vigil | `src/story.ts`, `src/vigil.ts` |
| Prologue | Narrated opening: voice-over, CRT TV card, cinematic blinks, dust, tone shifts | `src/prologue.ts`, `src/prologue-visuals.ts` |
| Hands | First-person arms posed live with two-bone IK | `src/hands.ts` |
| Look | Candle flames, flashlight shadows, stained glass, weathering shaders, bloom, grain, vignette | `src/cinematic.ts`, `src/flashlight.ts` |
| Sound | Web Audio with HRTF positioning, occlusion and reverb, a recorded score, and a synthesized fallback | `src/audio.ts`, `src/score.ts` |

### The observation rule

A statue's bounds cover every pose at every facing. Every proposed step is checked against what the player can see. These invariants are enforced by tests:

1. **Conservative wins every ambiguity.** Any doubt means the statue counts as watched and stays still.
2. **One solid must hide it completely.** Two blockers that each cover half do not.
3. **Lighting fails closed.** Missing light data means the statue is observable.
4. **Floor reflections count.**
5. **Bounds cover all morph poses at all yaw angles.**

### Performance

- At most 6 point lights and 2 unshadowed spotlights are drawn at once, chosen each frame by how much they light the view (`src/lightpool.ts`). The light count never changes, so no shader recompiles.
- Shaders compile in the background, then warm up one material at a time, so loading never freezes the page.
- Heavy scans draw simplified triangles at a distance, made by meshoptimizer from the same vertices (`src/lod.ts`).
- The floor reflection draws only statues, flames and glowing glass, every other frame.
- Tone mapping, FXAA and the film finish are one full-screen pass. There is no MSAA, and bloom runs at half resolution.
- Resolution follows the GPU's frame time toward 60 fps, and falls back to Performance rendering on weak GPUs.

## Built with Kiro

Blinkless is a Kiroween 2026 entry. The `.kiro/` folder is committed and holds the planning and guard rails used during the project:

| Folder | Contents |
| --- | --- |
| `.kiro/specs/` | 7 specs, each with `requirements.md`, `design.md` and `tasks.md` (visibility, encounter arc, second angel, levels and vigil, annex and cherubs, prologue and story, adaptive audio) |
| `.kiro/steering/` | 8 rule files: project overview, coding standards, visibility rules, rendering, audio, levels and story, asset pipeline, testing and release |
| `.kiro/hooks/` | 5 hooks: run tests on source save, guard the visibility invariants, regenerate the asset manifest, release check after build, session orientation |
| `.kiro/settings/mcp.json` | MCP servers: Kiln workspace, Playwright, fetch, sequential thinking |

Each spec names the code it covers and the tests that enforce it. [KIRO.md](KIRO.md) maps every spec to its source files.

Kiro was used for specs, steering, hooks, the title menu, prologue and credits work, and verification. The core game code was written earlier with Claude Code in the same editor. The prologue voice-over and visuals in this repository were built in later sessions.

### Evidence

The screenshots below were taken during development.

<table>
<tr>
<td align="center" width="50%">

**Kiro IDE — active session**

![Kiro IDE — specs tree and MCP config open, agent running](docs/media/screenshot.jpg)

*`.kiro` specs tree, `mcp.json` open, agent working in the right panel*

</td>
<td align="center" width="50%">

**Kiroween bonus credits**

![Kiro billing — kiroween-20-26, 4000/4000 used](docs/media/credit.jpg)

*Code `kiroween-20-26` · 4 000 / 4 000 credits used over the project*

</td>
</tr>
</table>

> **Note:** screenshots are saved in `docs/media/`. If the images above appear broken, the files have not been committed yet.

## Verify and deploy

```sh
npm test
npm run build
npm run check:release
npm run preview -- --port 4188
```

- **Tests** use the Node.js built-in runner and run headless, with no browser or WebGL. They cover visibility, reflections, darkness, the flashlight, swept movement, statue separation, navigation, floor heights and doorways, and the fairness of the final vigil.
- **Release check** scans the repository and the build output for credentials, verifies the asset manifest, and rejects development controls in the production bundle.
- **Deploy** is a static site. On Vercel, the Vite integration runs `npm run build` and serves `dist/` (see [vercel.json](vercel.json)). No environment variables are needed. Set `SITE_URL` for a custom domain; canonical and social-preview links are filled in at build time.

## Project map

```text
src/              Gameplay, world, story, prologue, audio, hands and UI
public/assets/    Optimized models, textures and recordings
public/fonts/     Bundled fonts and their licences
assets/source/    Source models, scans, props and generation receipts
scripts/          Asset fetching, preparation, optimization and verification
tests/            Gameplay and level regression tests
inspector/        Dev-only asset inspector (not shipped)
docs/media/       README images
.kiro/            Specs, steering rules, hooks and MCP config
```

## Assets and credits

Blinkless is made by **Team ChronoStrider** and designed by **GhostCache_**.

It is an unofficial fan work inspired by the Weeping Angels of *Doctor Who*, created by Steven Moffat and first seen in "Blink" (BBC One, 2007). It is not affiliated with or endorsed by the BBC.

- **Models:** sculpture scans and the first-person arms are CC BY 4.0 Sketchfab models. Furniture and props come from Poly Haven (CC0).
- **Audio:** music, effects, Ashcombe's voice and the prologue narration were made with ElevenLabs.
- **Fonts:** SIL Open Font License.

Every third-party asset, with its licence and changes, is listed in [ASSET_CREDITS.md](ASSET_CREDITS.md) and credited in the game.

**Licence notes**

- **ElevenLabs:** audio from the free plan is for non-commercial use only. A commercial release needs a paid plan or replacement audio.
- **Ambrose's figure:** it falls under a licence that excludes the EU, the UK and South Korea.

**Asset pipeline.** Runtime files live in `public/assets/`; their sources and receipts are in `assets/source/`. [ASSET_MANIFEST.json](ASSET_MANIFEST.json) records sizes and checksums and is regenerated with `node scripts/asset-manifest.mjs`. The scripts in `scripts/` rebuild the scans, props and audio:

- `fetch-sketchfab.mjs`, `fit-scan.mjs`
- `fetch-polyhaven.mjs`, `prep-props.mjs`
- `elevenlabs-audio.mjs`, `prologue-voice.mjs`
- `optimize-models.mjs`

Credentials go in a local `.env`, never in the repository.

---

<div align="center">

[![Team ChronoStrider](docs/media/chronostrider-logo.webp)](https://github.com/AtlasRoX/Blinkless) &nbsp; [![GhostCache_](docs/media/ghostcache-logo.webp)](https://github.com/AtlasRoX)

**Made with [Kiro](https://kiro.dev) · [Kiroween 2026](https://kiroween.devpost.com)**

© 2026 · Unofficial fan work inspired by *Doctor Who* (BBC) · Not affiliated with or endorsed by the BBC

</div>
