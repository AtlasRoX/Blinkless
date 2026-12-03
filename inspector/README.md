# Asset inspector

A development-only page for looking at every 3D element in Blinkless, on its own, under controlled light.

Run `npm run dev`, then open <http://127.0.0.1:4187/inspector/>. You can link straight to one element with its id, for example `/inspector/#angel`.

It is not part of the production build and is excluded from deployment (see `.vercelignore`).

## What it shows

| Group | Element | Comes from |
| --- | --- | --- |
| Characters | Carved angel (the Wakeful), with its four poses | `public/assets/angel-game.glb`, `src/angels.ts` |
| Props | Carved oak pew | `public/assets/pew-game.glb` |
| Props | Sacristy power cabinet, tripped or powered | `src/power-cabinet.ts` |
| Props | Player flashlight | `src/flashlight.ts` |
| Materials | Limestone, flagstone and oak, each on a sphere, a block and a floor tile | `public/assets/*-{basecolor,normal,roughness}.webp` |

Every element loads through the same code the game uses, so what you see here is what ships.

## Tuning (fix appearance)

- **3D:** click any surface (or use the dropdown) to pick its material, then change colour, glow, roughness, metalness, normal depth, reflections or opacity. Changed fields turn gold.
- **Art:** every image in `public/assets` is listed under *Art*. Adjust brightness, contrast, saturation, hue and opacity.
- **Save:** <kbd>Ctrl</kbd>+<kbd>S</kbd> or *Save* writes `public/tuning.json` through the dev server. *Copy JSON* copies it instead.
- **In game:** `src/tuning.ts` loads `tuning.json` at startup. It applies material overrides by `material.name` and art overrides as CSS filters on matching `<img>` tags. No source edits needed.

Materials match by name. Code-built ones are named in source (`world.stone`, `cabinet.steel`, `flashlight.paint`). GLB ones get a prefix at load (`angel.*`, `pew.*`). Materials shown as *unnamed* preview only and are not saved. To make one tunable, give it a `name`.

## Controls

- **Lighting:** Studio (neutral), Chapel (candle and moonlight) or Flashlight (a beam from the camera in the dark).
- **Element:** angel pose, cabinet power state, and for materials the channel (lit, base colour, normal, roughness) and tiling.
- **Display:** weathering on or off, wireframe, bounding box, turntable.
- **Stats:** real-world size in metres, meshes, triangles, vertices, materials, and every texture with its resolution.
- **Keys:** <kbd>↑</kbd> / <kbd>↓</kbd> change element, <kbd>F</kbd> reframes the camera. Drag to orbit, scroll to zoom.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page layout |
| `inspector.css` | Styles |
| `catalog.ts` | The list of elements and how each one loads. Add new elements here. |
| `main.ts` | Stage, lighting presets, selection, picking, stats and controls |
| `tune.ts` | Tune panel and saving |
| `../src/tuning.ts` | Override format, shared with the game |
| `../vite.config.ts` | Dev-only `/__inspector/art` and `/__inspector/tuning` endpoints |

## Adding an element

Add an entry to `catalog` in `catalog.ts` with an `id`, `name`, `group`, `source` files, `notes`, and a `load()` that returns the object to show plus any controls.
