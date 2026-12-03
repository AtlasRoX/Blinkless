# Blinkless — Coding Standards

## Language and style

- **TypeScript strict mode** throughout. No `any` unless explicitly required by a third-party type gap, and always with a comment explaining why.
- Prefer `const` over `let`; never `var`.
- Use ES module syntax (`import`/`export`). No CommonJS.
- Keep files focused: one primary export per file, co-located helpers.
- Inline types are fine for small shapes; use `type` aliases for anything reused across files.
- No default exports (named only), except where a framework requires it.

## Naming

- `camelCase` for functions, variables, and class members.
- `PascalCase` for classes and type aliases.
- `UPPER_SNAKE_CASE` for compile-time constants (`OPENING_TIMING`, `MIN`, `N`).
- Descriptive names. Single-letter variables only inside a tight mathematical expression where the domain convention uses them (e.g. `x`, `z` for 3D coordinates).

## Three.js conventions

- Never call `camera.updateMatrixWorld()` speculatively; call it only once per frame or when geometry has changed.
- Reuse `THREE.Vector3` / `THREE.Matrix4` instances in hot paths — avoid allocations per frame.
- Keep the `PointLight` slot for the flashlight barrel spill in the scene at zero intensity, never remove it; removing lights forces a shader recompile.
- Material patches via `onBeforeCompile` must set `customProgramCacheKey` to a stable string derived from the parameters, so the cache invalidates on change but not on re-render.
- Use `THREE.MathUtils.damp` for frame-rate-independent exponential smoothing, not `lerp` with a fixed coefficient.

## Observation system invariants (DO NOT VIOLATE)

These rules are encoded in `src/visibility.ts` and `src/illumination.ts`. All gameplay code must respect them.

1. **Conservative wins every ambiguity.** If there is any doubt whether an angel is visible, treat it as visible (frozen). Never treat uncertainty as "unobserved".
2. **A single solid must fully occlude the angel.** Two side-by-side blockers, each covering half the corners, do not constitute full occlusion. This prevents clipping through visible gaps.
3. **Lighting is fail-closed.** Missing or incomplete lighting information means the angel is considered observable. Dark + no lighting data ≠ safe.
4. **Floor reflections count.** `isObserved` mirrors bounds about the damp floor plane. Do not bypass this check for performance without also removing the floor's `reflectionEnabled` flag.
5. **Bounds must cover all morph poses at all yaw angles.** `observationBounds()` returns a conservative AABB for this reason. Do not substitute the mesh's current bounding box.

## Horror director rules

- `HorrorDirector` is pure game state. No rendering or audio dependencies inside `src/horror.ts`.
- Blackout timing uses **absolute elapsed time**, not accumulated deltas, to stay accurate across frame rates and pauses.
- `shouldAwakenAngel` determines awakening; nothing outside `src/horror.ts` should duplicate this logic.

## Tests

- All tests use the **Node.js built-in test runner** (`node:test`, `node:assert/strict`). No Jest, Vitest, or other frameworks.
- Run with: `node --import tsx --test tests/*.test.ts` (or `npm test`).
- Tests must not depend on a live browser, WebGL context, or audio API — only headless Node.js with Three.js's math utilities.
- When adding a feature that touches visibility, illumination, horror pacing, or angel movement: add a regression test before shipping.
- Test names describe the invariant being checked, not the implementation detail.

## Security

- **No credentials in source or build output.** `FAL_KEY` and all generation endpoints are stripped from production. `scripts/check-release.mjs` enforces this.
- Never use a `VITE_` prefix for secrets — that exposes them to the browser bundle.
- Store secrets in `.env.local` only. `.env.local` is git-ignored.
- Run `npm run check:release` before every deploy.

## Performance targets

- 60 fps on a mid-range desktop GPU at 1080p in High quality mode.
- Performance mode (0.85× DPR, no reflection, no bloom) must run on integrated graphics.
- No allocations per frame in hot paths (visibility checks, angel update loop, flashlight update).
- Static geometry merged by material; pews use GPU instancing.

## Asset conventions

- Runtime assets live in `public/assets/` as `.webp` (textures) or `.glb` (models).
- Source assets live in `assets/source/` and are **not** shipped.
- Always regenerate `ASSET_MANIFEST.json` after changing public assets: `node scripts/asset-manifest.mjs`.
- GLBs must be Meshopt-compressed before shipping: `node scripts/optimize-models.mjs`.
