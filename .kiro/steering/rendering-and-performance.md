---
inclusion: fileMatch
fileMatchPattern: "src/world.ts,src/cinematic.ts,src/lightpool.ts,src/lod.ts,src/merge.ts,src/flashlight.ts,src/hands.ts,src/power-cabinet.ts,src/main.ts"
---
# Blinkless — Rendering & Performance
Loads when you edit rendering, world-building or the main loop. The governing idea: **never change the number of lights or the shader set at runtime** (recompiles freeze the page, especially through Direct3D on Windows). Trade pixels, not shaders. Rendering code must not alter anything the observation rules read (see `visibility-rules.md`).

## Renderer and post-processing (`src/main.ts`)
- `WebGLRenderer` with `antialias`, `powerPreference:'high-performance'`, `PCFShadowMap` (the comment in `main.ts` says PCFSoft doubles shader programs and freezes the first frame), ACES filmic tone mapping, `renderer.info.autoReset=false` (reset manually each frame).
- `EffectComposer` with a `HalfFloatType` target and `samples:0`: `RenderPass` -> `UnrealBloomPass` (strength .25, radius .55, threshold .95; `setSize` overridden to half resolution) -> `ShaderPass(FinishShader)`.
- `FinishShader` (`src/cinematic.ts`) does tone mapping, FXAA, lens fringe, grade, vignette and grain in **one** full-screen pass. Uniforms: `time`, `stress` (set from `horror.fear`), `exposure`, `texel`. `resize()` must update `film.uniforms.texel` with the pixel ratio.
- Environment: `RoomEnvironment` through `PMREMGenerator`, `scene.environmentIntensity = .075`.

## Frame loop
`frame(now)` in `main.ts`: `requestAnimationFrame` first; `raw` = real delta, `dt = min(raw, .05)`; gameplay `update(dt)` only in `playing` mode and only if `raw < .4`; then `world.update(...)`, `lightPool.update(camera)`, `cherubs.detail(camera)`, `updateLods(camera)`, `adaptResolution(...)`, `renderer.info.reset()`, and `composer.render()` only once `ready`. Do not draw before the chapel is complete: lights added late would recompile every visible material.

## Quality modes
- `quality` boolean (High / Performance), toggled by `toggleQuality()` (buttons `#quality-menu`, `#quality-pause`). High: pixel ratio cap 1.35, floor reflection on, bloom on. Performance: cap 0.85, `camera.userData.reflectionEnabled=false`, `world.reflection.visible=false`, `bloom.enabled=false`.
- `camera.userData.reflectionEnabled` is read by the observation code: turning the reflection off must go through `toggleQuality()` so both stay in sync.
- Adaptive resolution (`adaptResolution`): frame-time EMA; aims for ~15 ms by scaling `resScale` (0.5..1, steps of 0.05) outside a 13-19 ms dead band, with cooldowns (each change reallocates render targets). If still above 26 ms at the 0.5 floor for 3 s in High, it switches to Performance once and shows a notice. Disabled outside `playing`; `window.__lockRes` pins it in DEV.
- Targets: 60 fps at 1080p High on a mid-range GPU; Performance runs on integrated graphics.

## Light pooling (`src/lightpool.ts`)
- `makeLightPool(scene, budget, spotBudget)` collects all `PointLight`s and all **non-shadow-casting** `SpotLight`s. The moon and the flashlight cast shadows and are never pooled.
- `update(camera)` scores each eligible light (intensity x range^2/(range^2+d^2) x frustum factor x facing), keeps exactly `budget` visible, and uses hysteresis (a newcomer needs >1.3x + .02 of the dropped light's score). Lights under hidden parents are ignored, so the visible count is constant.
- `main.ts` uses `POINT_LIGHT_BUDGET = 6` and `SPOT_LIGHT_BUDGET = 2`. Do not add or remove lights at runtime; set `intensity` to 0 or toggle pool membership instead.
- The flashlight spill `PointLight` (`createFlashlight` in `src/flashlight.ts`) stays in the scene at intensity 0 when the torch is down: "Keep the light slot present so drawing the torch never recompiles the room."

## LOD (`src/lod.ts`, `src/cherubs.ts`)
- `simplify(g, ratio, error)` uses `MeshoptSimplifier` on the **index buffer only**, sharing all vertex attributes, so skinned/morph poses still work. Bounds are copied from the full geometry, so observation bounds never change. Returns the original if the simplified result is not under 90% of the index.
- `addLod(mesh, ratio, distance)`, `updateLods(camera)` (called each frame), `lodReady` (await before use), `lodStats()`.
- `main.ts` registers meshes whose first material name matches `pew|angel|ambrose|prop|sanctuary.veiled`, with at least 15 000 triangles and no transparency: instanced meshes at ratio 0.5 always (`distance 0`), others at 0.3 beyond `LOD_DISTANCE = 7`. Merged architecture is never LOD'd.
- Cherubs have their own swap (`cherubs.detail`, `LOD_DISTANCE = 6` in `cherubs.ts`, quarter triangles).

## Geometry merging and instancing
- `mergeTracked(parts)` (`src/merge.ts`) wraps `mergeGeometries` and records `userData.pieces` ranges for the inspector. `world.ts` and `power-cabinet.ts` batch static geometry by material and dispose the inputs afterwards.
- Pews are an `InstancedMesh` built in `world.ts` (`setMatrixAt` per pew). Prefer instancing for repeated heavy props; prefer merging by material for static architecture.
- `src/annex.ts` receives the chapel's helpers (`box`, `cylinder`, `arch`, `add`) so its stone joins the same batches.

## Shader patches (`src/cinematic.ts`)
- `weather(material, {grime, dampHeight?, moss?, puddles?})` patches `MeshStandardMaterial` via `onBeforeCompile` (world-space fbm noise, rising damp, moss, puddles; instancing aware). Amounts are **uniforms** and `customProgramCacheKey` is the constant `'weather'`, so all weathered materials with equal maps share one program. Changing a recipe does not recompile.
- `setWeathered(material, on)` switches it off (`'weather:off'` key). Any new `onBeforeCompile` patch must set a stable `customProgramCacheKey`.
- Name materials (`nameMaterials(prefix, {...})` in `tuning.ts`): `main.ts` relies on names for the reflection layer regex (`REFLECTED`) and the LOD regex.

## Floor reflection (`world.ts`, `main.ts`)
- `Reflector` plane (512x512, `multisample:0`) over the floor at y=0.006, refreshed every other frame (`onBeforeRender` wrapper).
- Only materials matching `REFLECTED` (angels, cherubs, Ambrose, veiled, red glass, gilt, window/stainedGlass/wax/bulb), points and lamp materials are on `REFLECTED_LAYER = 1`. **All lights are on that layer too** so the reflection sees the same light count.

## Load-time shader warm-up
`init()` in `main.ts`: build world -> layers -> LODs -> `makeLightPool` -> `world.annex.warm(true)` -> `renderer.compileAsync` against `composer.readBuffer` (compile for the render target actually drawn into) -> `warmPrograms()` (draw each distinct material once, a few per tick, never hiding meshes that carry a light) -> `ready = true`. Keep later-chapter objects included in this warm-up or they will hitch on first sight.

## First-person items
- `createFlashlight(camera)` (`flashlight.ts`): group parented to the camera; `update(dt, raised, time, moving, fear)` uses `THREE.MathUtils.damp` and returns a smoothstepped `amount`.
- `loadHands(camera)` (`hands.ts`): returns `null` if `/assets/hands.glb` is missing. Two-bone IK per arm; module-level scratch vectors/quaternions (`_a`, `_m`, `_q` ...) avoid per-frame allocation. Keep that pattern; `update(dt)` is per frame, `gripPoint`, `gripAxis`, `hang` take an `out` vector.
- `createPowerCabinet()` returns `{group, setPowered}`; geometry is merged per material with `mergeTracked`.

## Performance rules
1. No allocations in per-frame code (visibility, angel loop, flashlight, hands, light pool). Reuse module-level `Vector3`/`Matrix4`. (Known exception: `lightpool.ts` builds small arrays each update; do not copy that into hotter paths.)
2. Use `THREE.MathUtils.damp` or `damp(k, dt)` from `cinematic.ts` for smoothing, not fixed-coefficient `lerp`.
3. `camera.updateMatrixWorld()` only once per frame or after a real change.
4. Static geometry merged by material; repeated props instanced; heavy scans get LOD.
5. Never remove a light or change a material's shader defines at runtime.
6. Measure with `node scripts/benchmark.mjs` (dev server on 4187) before and after rendering changes; compare `medianMs` and `p95Ms` for `high` and `performance`.
