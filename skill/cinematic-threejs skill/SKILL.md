---
name: "cinematic-threejs"
description: "Art-direct and build cinematic, game-quality 3D scenes in Three.js/WebGL: lens, composition, lighting moods, atmosphere, post-processing, camera moves, and a screenshot review loop."
---

# Cinematic Three.js

The goal is a frame that looks like key art from a AAA game trailer, not a tech demo. Most Three.js scenes look cheap for the same reasons: flat lighting, no atmosphere, wrong lens, linear camera motion, no tone mapping, and bloom on everything. This skill is the art-direction layer: every decision serves the shot.

## Workflow (always in this order)

1. **Write a shot brief** before any code (5 lines max):
   - Mood in 3 words (e.g. "dread, stillness, sacred")
   - Focal subject, and where it sits in frame (thirds intersection or dead center for confrontation)
   - Lens (mm) and camera height (low / eye / high)
   - Key light direction + colour, accent colour (one only)
   - Camera move (push-in, orbit, crane, rail, static)
2. **Greybox the composition**: grey MeshStandardMaterial only, one key light. Screenshot. Fix framing before anything else.
3. **Light** the scene using a mood recipe below.
4. **Materials**: roughness/metalness variation, no pure black (#000) or pure white (#fff) albedo.
5. **Atmosphere**: fog, environment map, depth layers.
6. **Post stack**: bloom (selective), grade, vignette, grain, letterbox.
7. **Camera motion** with easing and damping.
8. **Review loop** (see below): screenshot, critique, fix. Repeat at least twice.
9. **Performance pass** against the budget.

Never skip step 1 or step 8.

## Renderer baseline

```js
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; // AgXToneMapping for less saturated, filmic highlights
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// HalfFloat + MSAA render target: keeps HDR values for selective bloom and keeps edges smooth inside the composer
const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
```

Rules:
- Tone mapping is mandatory. Without it highlights clip and colours look plastic.
- Textures that hold colour (albedo, emissive) must be `texture.colorSpace = THREE.SRGBColorSpace`; data textures (normal, roughness, AO) stay linear.
- Lights are physically based (r155+): point/spot lights use decay 2 and often need intensities in the tens to hundreds, depending on distance. Tune by eye with screenshots, not by guessing.
- Check the installed three version (`npm ls three`) before using APIs; names change between releases (e.g. RGBELoader vs HDRLoader).

## Lens and camera

Use real focal lengths, not raw FOV: `camera.setFocalLength(mm)` (35 mm film gauge by default).

| Lens | Use |
|---|---|
| 18-24 mm | Establishing shots, vast environments, dramatic low-angle heroes. Distorts faces. |
| 35 mm | Environment + character, the default game-trailer lens. |
| 50 mm | Natural, neutral, dialogue. |
| 85 mm | Portraits, close-ups, intimacy, background falls away. |
| 135 mm+ | Compression: stacks layers, makes distant threats feel close. |

- Camera height tells the story: low = power/threat, high = vulnerability, eye-level = neutral.
- Tight near/far planes (e.g. 0.1 to 200, not 0.001 to 1e6) to avoid z-fighting.
- Consider a 2.39:1 letterbox for trailer feel (bars in a final shader pass or CSS overlay).

## Composition

- One focal point per shot. Everything else (light, colour, sharpness, lines) leads to it.
- Build three depth layers: dark foreground frame (pillars, foliage, rocks), lit midground subject, hazy background. Depth sells scale.
- Subject on a thirds intersection, or dead center for symmetry, confrontation, or the sacred.
- Silhouette test: the subject must read as a solid shape against the background. If not, add a rim light or change the background value.
- Leave negative space in the direction the subject faces or moves.
- Value structure: when the frame is converted to greyscale, the brightest area should be at or next to the focal point.

## Lighting recipes

Always motivate light: every light should have a believable source (window, sun, fire, screen, moon).

| Mood | Key | Fill | Rim / accent | Atmosphere |
|---|---|---|---|---|
| Horror / dread | Cold, low intensity, from above or behind | Almost none (ratio 1:8+) | One saturated accent (blood red, sickly green) from behind | Dense FogExp2, crushed blacks |
| Epic fantasy | Low warm sun, golden hour, side/back | Cool sky blue from opposite side | Warm rim on silhouettes | Light haze, god-ray shafts, dust motes |
| Sci-fi | Cool overhead panels | Teal or neutral | Cyan/orange emissives that bloom | Clean, glossy MeshPhysicalMaterial, reflections |
| Melancholy | Soft overcast, large area light | High fill, low contrast | None | Desaturated grade, light fog |
| Action / heroic | Hard key at 45 degrees | Moderate | Strong rim from behind | Sparks, embers, motion |

Techniques:
- Warm key + cool fill (or the reverse) gives instant depth. Keep one accent colour; three competing hues kill the mood.
- Environment light: load an HDRI via PMREMGenerator and set `scene.environment` (lower `scene.environmentIntensity` for dark moods). Use it for reflections even if the background is a solid colour.
- Shadows: one shadow-casting directional light, tight shadow camera bounds around the playable area, `mapSize` 2048, `normalBias` around 0.02 to avoid acne. Don't give every light shadows.
- Fake volumetrics cheaply: additive cone meshes or planes with gradient alpha for light shafts, plus particles (dust, embers, ash) catching the key light.

## Atmosphere

- `scene.fog = new THREE.FogExp2(color, density)` with the fog colour matching the background/horizon. Density is usually 0.01 to 0.05.
- Use a background gradient or a blurred HDRI (`scene.backgroundBlurriness`) rather than a flat colour.
- Particles: a few hundred points/sprites with slow drift and size attenuation, never uniformly spread; cluster them in light.

## Post-processing stack

Order matters:

```js
composer.addPass(new RenderPass(scene, camera));
// Selective bloom: only HDR values above ~1 glow. Push emissiveIntensity on things that should glow.
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.4, 1.0));
composer.addPass(new OutputPass()); // tone mapping + colour space conversion happen here
composer.addPass(new ShaderPass(FinishShader)); // vignette + grain in display space, after OutputPass
```

```js
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.35 }, uGrain: { value: 0.04 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uVignette, uGrain; varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5));
      c.rgb *= 1.0 - uVignette * smoothstep(0.3, 0.85, d);
      c.rgb += (rand(vUv + fract(uTime)) - 0.5) * uGrain;
      gl_FragColor = c;
    }`
};
```

Rules:
- Bloom is for light sources and emissives only. If walls glow, the threshold is too low.
- Grain 0.02 to 0.05, vignette 0.2 to 0.4. Subtle is the point.
- Colour grade with a LUT (`LUTPass` + `LUTCubeLoader` with a .cube file) when a specific film look is needed.
- Depth of field (`BokehPass`) only for close-ups and hero shots; it is expensive and blurs gameplay readability.
- Ambient occlusion (`GTAOPass` / SAO) adds grounding in contact areas; skip it on low-end targets.
- For heavy stacks, consider the pmndrs `postprocessing` library, which merges effects into fewer passes.
- Always handle resize: renderer, composer, camera aspect, bloom resolution.

## Camera motion

Linear motion looks robotic. Use frame-rate-independent damping and eased paths.

```js
const damp = (k, dt) => 1 - Math.exp(-k * dt);
camera.position.lerp(targetPos, damp(3, dt));
lookTarget.lerp(focusPoint, damp(4, dt));
camera.lookAt(lookTarget);
```

- Rails: `CatmullRomCurve3` through key positions; drive `t` with an ease-in-out curve, not linear time.
- Slow push-in (a few percent of distance over several seconds) adds tension to any static shot.
- Handheld feel: sum of 2 to 3 low-frequency sines at tiny amplitudes on position and rotation. Never random per-frame jitter.
- Parallax: move the camera sideways a little while foreground objects pass; it sells depth more than anything.
- Cut instead of moving when changing subject; hold each shot long enough to read.

## Materials

- MeshStandardMaterial by default; MeshPhysicalMaterial for clearcoat, glass, wet surfaces, car paint.
- Vary roughness across a surface (roughness map or noise); uniform roughness reads as CG.
- Albedo stays in the 0.04 to 0.9 range; pure black and pure white never exist in real materials.
- Edge wear, dirt, and moss in crevices make stone and metal feel real.
- Compressed assets: glTF with Draco/Meshopt geometry and KTX2 textures.

## Review loop (mandatory)

1. Serve the scene and capture a screenshot (Playwright headless or a browser tool), then view it.
2. Critique against this list, in order:
   - Is there one clear focal point? Does the eye land there first?
   - Does the subject silhouette read?
   - Are there three depth layers?
   - Is the light motivated, with a clear key direction and a contrast ratio that fits the mood?
   - Is there a single dominant accent colour?
   - Is bloom limited to light sources?
   - Are blacks and highlights intentional, not clipped or muddy?
   - Does the frame still read when shrunk to thumbnail size?
3. Fix the single biggest problem, screenshot again. Repeat until the list passes.

Report the final screenshot with the shot brief to the user.

## Performance budget (60 fps on a mid-range laptop GPU)

- Under ~300 draw calls; use InstancedMesh for repeated props.
- One shadow-casting light; shadow maps at 2048 max.
- Pixel ratio capped at 2; drop to 1 or 1.5 adaptively if frame time exceeds budget.
- Bloom and other post at half resolution where possible.
- Dispose geometries, materials, textures, and render targets when removing objects.
- Measure with `renderer.info` and the browser performance panel, not by feel.

## Anti-patterns

- No tone mapping, or default ambient light flooding everything.
- Bloom on the whole frame.
- Rainbow lighting (many coloured lights with no hierarchy).
- 75-degree default FOV for everything.
- Camera orbiting at constant speed with OrbitControls autoRotate as the "cinematic" shot.
- Perfectly clean, uniform materials.
- Fog colour that doesn't match the background.
- Declaring the scene done without looking at a screenshot.