# Asset credits and licences

Every third-party or generated asset used by Blinkless, with its source and terms. CC BY assets must also be credited in the game.

## Generated with fal (original production pipeline)

Made through the fal queue API by [scripts/generate-assets.mjs](scripts/generate-assets.mjs); jobs are recorded in `ASSET_MANIFEST.json`. Terms follow the fal account and each model's page at the time of generation.

| Asset | Model |
| --- | --- |
| `public/assets/angel-game.glb` | Nano Banana 2 reference image, Meshy v7 image-to-3D, Blender clean-up and poses |
| `public/assets/pew-game.glb` | Nano Banana 2 reference image, Meshy v7 image-to-3D |
| `public/assets/limestone-*.webp`, `floor-*.webp`, `wood-*.webp` | PATINA material maps |
| `public/assets/breath-*.mp3`, `stone-*.mp3`, `candle-snuff.mp3`, `chapel-ambience.mp3`, `iron-gate.mp3`, `flashlight-draw.mp3` | ElevenLabs Sound Effects v2 on fal |

## Generated with ElevenLabs directly

| Asset | Made with | Terms |
| --- | --- | --- |
| `public/assets/fx-*.mp3`, `music-*.mp3`, `vo-ashcombe-1.mp3` (Chapter IV adds `fx-strepitus`, `fx-windlass`, `fx-lamp-light`, `music-light`; Chapter V adds `music-vigil`, `music-lauds`, `fx-dawn-birds`, `fx-pen`; the crypt, tower and ending D add `fx-passing-bell`, `fx-crypt`, `fx-crowd`) | ElevenLabs (free plan): sound effects and text-to-speech | Free-plan output is for **non-commercial use only** and must be **attributed to ElevenLabs** when shared ([ElevenLabs help](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform), [sound effects terms](https://elevenlabs.io/sound-effects-terms)). A commercial release needs a paid plan or replacement audio. |

## Generated 3D

| Asset | Made with | Terms |
| --- | --- | --- |
| `public/assets/ambrose.glb` | Reference image: FLUX.1-schnell (Apache 2.0). Mesh: Tencent Hunyuan3D-2 (public Hugging Face demo, shape only) | The [Tencent Hunyuan 3D 2.0 Community License](https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE) **excludes the European Union, the United Kingdom and South Korea** from its territory. Treat this asset as provisional and replace it before a public release reachable from those regions (for example with a CC BY scan or a TRELLIS mesh, MIT licence). |
| `public/assets/oilcan.glb`, `assets/source/*.kiln.js` (the Kiln cherub sources are kept but no longer shipped) | Kiln (procedural, authored for this project) | Project-owned. |
| The watch-house, crypt, tower and churchyard (`src/annex.ts`): architecture, bell, clock movement, headstones, cot, kettle, photographs, letter | Procedural geometry and canvas textures, authored for this project; stone and wood reuse the chapel's PATINA maps | Project-owned. |

## Fonts

| Font | Licence |
| --- | --- |
| Cormorant Garamond, Manrope, Nothing You Could Do | SIL Open Font License (see `public/fonts/*-OFL.txt`) |

## Sculpture scans in the game (Sketchfab)

Downloaded with [scripts/fetch-sketchfab.mjs](scripts/fetch-sketchfab.mjs) and fitted with [scripts/fit-scan.mjs](scripts/fit-scan.mjs). Credited in the game (title screen, CREDITS). Changes made: simplified (decimated), rescaled, reoriented, tinted and weathered; the Cherub Statue's colour map is derived from its own occlusion map.

| Use | Model | Author | Licence | Runtime file |
| --- | --- | --- | --- | --- |
| Mourning cherubs | [Cherub Statue](https://sketchfab.com/3d-models/cherub-statue-786df646b174422599a6c9ab3f2198ce) | JM3D | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | `public/assets/cherub-mourning.glb` |
| Silence cherubs | [Seated Cupid - Rijksmuseum](https://sketchfab.com/3d-models/seated-cupid-rijksmuseum-921f91e7667b44759c5a92d27622c904) | Moshe Caine | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | `public/assets/cherub-silence.glb` |
| Veiled figures in the reredos niches | [Veiled Woman Statue](https://sketchfab.com/3d-models/veiled-woman-statue-775547c0010f42da8e9ba431916fc56f) | kevjumba | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | `public/assets/veiled.glb` |
| First-person hands and coat sleeves | [FPS Arms](https://sketchfab.com/3d-models/fps-arms-c23ecebd0bb947059dc2448c8d3148e9) | HuskySkullz | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | `public/assets/hands.glb` (only its left arm is used, mirrored for the right; upper arm lengthened, sleeve recoloured, posed live by `src/hands.ts`) |

## Props in the game (Poly Haven, CC0)

Downloaded with [scripts/fetch-polyhaven.mjs](scripts/fetch-polyhaven.mjs) and prepared with [scripts/prep-props.mjs](scripts/prep-props.mjs) (clock stopped at 3:17, cabinet doors closed, candelabra flames removed, glass and brass materials simplified). CC0 needs no attribution; Poly Haven is thanked in the game's credits.

| Use | Model | Authors | Runtime file |
| --- | --- | --- | --- |
| Archive longcase clock | [Vintage Grandfather Clock 01](https://polyhaven.com/a/vintage_grandfather_clock_01) | Yann Kervran, James Ray Cock | `public/assets/prop-grandfather-clock.glb` |
| Sacristy vestment press | [Gothic Cabinet 01](https://polyhaven.com/a/GothicCabinet_01) | Kirill Sannikov | `public/assets/prop-gothic-cabinet.glb` |
| Sacristy chest | [Gothic Commode 01](https://polyhaven.com/a/GothicCommode_01) | Kirill Sannikov | `public/assets/prop-gothic-commode.glb` |
| Sacristy chair | [Wooden Chair 01](https://polyhaven.com/a/WoodenChair_01) | Jake Mobley | `public/assets/prop-gothic-chair.glb` |
| Hurricane lantern | [Lantern 01](https://polyhaven.com/a/Lantern_01) | Rajil Jose Macatangay | `public/assets/prop-lantern.glb` |
| Spare altar brass | [Brass Candleholders](https://polyhaven.com/a/brass_candleholders) | Tina | `public/assets/prop-candleholders.glb` |
| Archive encyclopaedias | [Book Encyclopedia Set 01](https://polyhaven.com/a/book_encyclopedia_set_01) | John Malcolm | `public/assets/prop-encyclopedias.glb` |
| The Sepulchre light (Chapter IV) | [Wooden Lantern 01](https://polyhaven.com/a/wooden_lantern_01) | James Ray Cock | `public/assets/prop-candle-lantern.glb` |

## Downloaded, not used yet

| Possible use | Model | Author | Licence |
| --- | --- | --- | --- |
| Garden group beyond the gate | [Putti Gruppe](https://sketchfab.com/3d-models/putti-gruppe-49342e3b3c7d4e3c92bb5525ffeb397f) | noe-3d.at | CC0 |
| Tomb relief | [Putti, Lucan Graveyard](https://sketchfab.com/3d-models/putti-lucan-graveyard-413ba962ea4f45859d9920d7d92cb1d1) | Archaeological Survey of Ireland | CC BY 4.0 |

Also downloaded while choosing the hands, not used: [Generic Leather Glove](https://sketchfab.com/3d-models/generic-leather-glove-20cd135432134121ac6e9c73164460c2) (POLYTRICITY, CC BY 4.0; not rigged) and [First Person hands rigged](https://sketchfab.com/3d-models/first-person-hands-rigged-547a45535f0c4fe787948f7a7a6a88db) (David Fischer, CC BY 4.0; untextured).

Rejected against the quality standard in `CLAUDE.md`: [Hooded draped figure statue](https://sketchfab.com/3d-models/hooded-draped-figure-statue-6cc9263833224554836561a2b268572b) (an empty CG cloth, not a statue) and [Hooded Figure Statue](https://sketchfab.com/3d-models/hooded-figure-statue-8e81aab2beaf413fbb33442d5418e549) (stylized game asset).
