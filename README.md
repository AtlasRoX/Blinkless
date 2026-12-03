![Blinkless](docs/media/banner.jpg)

# Blinkless

**The statues only move when you stop looking.**

A first-person horror game that plays in the browser. Ellis Hale comes to Saint Orison's Chapel on the night of 17 April 2026, looking for a grandfather they have not seen in years. Ambrose Hale is kneeling dead at the communion rail under a red lamp. The lamp is going out, and the stone figures that watched over him will not stay still once it does.

The night runs through the old hours of prayer, from Compline to Lauds, in five chapters. It has four endings, and what you do decides which one you reach.

Desktop keyboard and mouse required. Headphones recommended. Contains sudden darkness, threatening imagery and jump scares.

![Carrying the Sepulchre light through the nave.](docs/media/lantern.jpg)

## The rules

- **Watched, they freeze.** A statue cannot move while any part of it can be seen: a wing beside a column, or its reflection in the damp floor.
- **Blinking is looking away.** Your eyes must close now and then, and blinking gives them a moment.
- **An eye in the dark sees nothing.** In darkness you need light to see them: the flashlight, the candles, or the lantern you carry later.
- **Let none come within an arm's length.** A statue that reaches you takes you, even while you watch it. Walls and solid cover block contact.

Stone scrapes are positional, your breathing strains, and a heartbeat starts once you have seen a statue change.

![The chapel relit, its statues stopped where they stand.](docs/media/relit.jpg)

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

The chapel has more than its main path:

- **Watch-house:** where the watchmen slept.
- **Crypt:** down a stair from the sanctuary, it holds Orison's anchorhold. Its squint, a narrow slit in the wall, looks onto the chamber that was opened in 1887.
- **Tower:** a stair climbs to the ringing gallery, which holds the passing bell and looks down the whole nave.
- **Churchyard:** beyond the gate.

Some of what you find there leads to an ending you will not reach by the main path.

![From the tower: the village below the hill.](docs/media/village.jpg)

## Play locally

Use Node.js 22 or later.

```sh
npm ci
npm run dev
```

Open [localhost:4187](http://127.0.0.1:4187/). All assets and fonts are bundled. No API key is needed to install, build or play.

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

The pause menu has sensitivity, automatic blinking, sound, and High or Performance rendering. Performance mode lowers the resolution and turns off the floor reflection and bloom.

![At first light, the gate.](docs/media/all-eyes.jpg)

## How it is built

The game is client-side TypeScript on **Three.js 0.185.1** and **Vite 7**. It has no game server and makes no live generation or AI requests while you play.

- **World:** stone architecture built in code, merged by material, with optimized GLB scans and props for the sculptural detail. The floors carry you down into the crypt and up into the tower (`src/levels.ts`, `src/annex.ts`).
- **Observation:** a statue's bounds cover its current pose and facing. Every proposed step is checked against the camera frustum, opaque cover, floor reflections and the lights that can reveal it. If any part might be visible, the statue stays still.
- **Movement:** grid navigation around walls and furniture, with swept checks so statues never pass through each other or step into view.
- **Story:** a chapter-by-chapter director (`src/story.ts`) and the final vigil (`src/vigil.ts`). The full design is in [STORY.md](STORY.md).
- **Hands:** first-person arms posed live with two-bone IK; they hold the flashlight, carry the lantern, crank the windlass and pull the bell rope (`src/hands.ts`).
- **Look:** candle flames, the Tenebrae wave and its reverse, a shadow-casting flashlight, stained glass, dawn through the rose window, weathering shaders, bloom, ACES tone mapping, grain and vignette.
- **Performance:**
  - At most 6 point lights and 2 unshadowed spotlights are drawn at once, chosen each frame by how much they light the view (`src/lightpool.ts`); the light count never changes, so no shader ever recompiles.
  - Shaders compile in the background for the buffer the frame is really drawn into, then warm up one material at a time, so loading never freezes the page.
  - Heavy scans (angels, the Veiled, Ambrose, cherubs, pews) draw simplified triangles at a distance, made by meshoptimizer from the same vertices (`src/lod.ts`).
  - The floor reflection draws only statues, flames and glowing glass, every other frame.
  - Tone mapping, FXAA and the film finish are a single full-screen pass; there is no MSAA, and bloom runs at half resolution.
  - The resolution follows the GPU's frame time toward 60 fps, falling back to Performance rendering on weak GPUs.
- **Sound:** Web Audio with HRTF positioning, occlusion and reverb, plus a recorded score and effects; the score falls back to synthesis when a recording is missing.

## Assets and credits
Blinkless is made by **Team ChronoStrider** and designed by **AtlasRoX**. It is an unofficial fan work inspired by the Weeping Angels of *Doctor Who*, created by Steven Moffat and first seen in "Blink" (BBC One, 2007). It is not affiliated with or endorsed by the BBC.


Sculpture scans and the first-person arms are CC BY 4.0 Sketchfab models. Furniture and props come from Poly Haven (CC0). Music, effects and Ashcombe's voice were made with ElevenLabs. The fonts are under the SIL Open Font License. Every third-party asset, with its licence and changes, is listed in [ASSET_CREDITS.md](ASSET_CREDITS.md) and credited in the game.

Two licence notes:
- **ElevenLabs:** audio from the free plan is for non-commercial use only. A commercial release needs a paid plan or replacement audio.
- **Ambrose's figure:** it falls under a licence that excludes the EU, the UK and South Korea.

Runtime files live in `public/assets/`, and their sources and receipts in `assets/source/`. [ASSET_MANIFEST.json](ASSET_MANIFEST.json) records sizes and checksums. The fetch and preparation scripts in `scripts/` rebuild the scans, props and audio:
- `fetch-sketchfab.mjs` and `fit-scan.mjs`;
- `fetch-polyhaven.mjs` and `prep-props.mjs`;
- `elevenlabs-audio.mjs`;
- `optimize-models.mjs`.

Credentials go in a local `.env`, never in the repository.

## Verify and deploy

```sh
npm test
npm run build
npm run check:release
npm run preview -- --port 4188
```

The tests cover visibility, reflections, darkness, the flashlight, swept movement, statue separation, navigation, floor heights and doorways, and the fairness of the final vigil. The release check scans the repository and the build output for credentials, verifies the asset manifest, and rejects development controls in the production bundle.

The game deploys as a static site. On Vercel, the Vite integration runs `npm run build` and serves `dist/` (see [vercel.json](vercel.json)). No environment variables are needed. Set `SITE_URL` for a custom domain; the canonical and social-preview links are filled in at build time.

## Project map

```text
src/              Gameplay, world, story, audio, hands and UI
public/assets/    Optimized models, textures and recordings
public/fonts/     Bundled fonts and their licences
assets/source/    Source models, scans, props and generation receipts
scripts/          Asset fetching, preparation, optimization and verification
tests/            Gameplay and level regression tests
docs/media/       README images
```
