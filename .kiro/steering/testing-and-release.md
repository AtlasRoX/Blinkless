---
inclusion: fileMatch
fileMatchPattern: "tests/angel-capture.test.ts,tests/angel-collision.test.ts,tests/horror.test.ts,tests/illumination.test.ts,tests/levels.test.ts,tests/rules.test.ts,tests/vigil.test.ts,tests/visibility.test.ts,scripts/check-release.mjs,scripts/verify.mjs,scripts/production-smoke.mjs,scripts/benchmark.mjs,scripts/walkthrough.mjs,vercel.json"
---
# Blinkless — Testing & Release
Loads when you edit tests, release/verification scripts or `vercel.json`. Visibility-specific invariants are in `visibility-rules.md`.

## Unit tests (`tests/*.test.ts`)
Node built-in runner (`node:test`, `node:assert/strict`), headless, run through `tsx`. No browser, WebGL or audio. Test names state the invariant. Soundscape is stubbed with a type-only import.

| File | Covers |
|---|---|
| `visibility.test.ts` | `isObserved`/`Angel`: blackout grace, wing slivers, screen-edge slivers, separate blockers cannot hide a gap, step cannot cross a visible gap, a step into view cannot translate/turn/change pose, only fully closed eyes release, bounds cover all morph poses and yaws |
| `illumination.test.ts` | `canReveal` and lighting: darkness lets angels advance, torch freezes on the first frame, last light off releases, unknown lighting stays conservative, penumbra wing, column vs lit sliver, dark step across a beam, lit floor reflection, silhouette against a lit background, barrel spill, walls still block in darkness |
| `angel-capture.test.ts` | Loads the shipped angel GLB with glTF Transform + Meshopt. Capture when looking away (ambient or flashlight), lit angel outside range is harmless, contact is lethal even when watched, wall looking does not save, capture checked after the move step, walls prevent capture, inactive/grace cannot capture |
| `angel-collision.test.ts` | Two pursuers never overlap, no tunnelling, routing around inactive statues, an observed statue is never displaced, blocked passage wait/resume, clearance for wings and reaching poses at any yaw |
| `horror.test.ts` | `HorrorDirector`: second-angel awakening (`shouldAwakenAngel`), realization once, no proximity radar through walls, fear rise/recovery, opening timeline (warn 7 s, dark by 10 s), frame-rate independence, pause/reset, candle wave (`candleStrength`, `relightStrength`), checkpoint retry, story-mode Tenebrae |
| `rules.test.ts` | `world`/`navigation`: floor layout (`insideFloor`), `pathfind` around walls, observation needs sight line, low cover, floor reflection, floor fixtures block body and routing |
| `levels.test.ts` | `floorAt`/`onFloors`: stairs continuous, doorways passable at radius 0.23, at least 8 floor regions |
| `vigil.test.ts` | `VIGIL_SECONDS === LAUDS_AT`; fairness of `VIGIL_PACE` (half-watch < 0.85, 65% favouritism arrives, unwatched arrives before 70% of the vigil) |

Add a regression test whenever you touch visibility, illumination, horror pacing, angel movement, floors or vigil pacing.

## Run
```powershell
npm test                                   # node --import tsx --test tests/*.test.ts
node --import tsx --test tests/vigil.test.ts   # one file
npm run build                              # tsc --noEmit && vite build -> dist/
npm run check:release                      # needs dist/ built first
```

## Release scripts (`scripts/`)
- `check-release.mjs`: runs `git ls-files` (tracked + untracked, not ignored) and scans text files for credential patterns; fails on any `.env*` other than `.env.example`, `.pem`/`.key` files; requires `dist/index.html`; flags `.map`, `.env`, `.git`, `.vercel`, `*.job.json`, `*.result.json` inside `dist/`; fails if `dist` text contains `FAL_KEY`, `FAL_ENV_FILE`, `queue.fal.run`, `ELEVENLABS_API_KEY`, `api.elevenlabs.io`, `window.__game`, `setAngel:`, `captureAudio`; verifies every `runtime` entry of `ASSET_MANIFEST.json` by byte size and SHA-256; fails on any `VITE_*KEY|TOKEN|SECRET|PASSWORD` env var.
- `verify.mjs`: Playwright (`chrome` channel) against the dev server `http://127.0.0.1:4187/`. Uses `window.__game` (`snapshot`, `teleport`, `setAngel`, `setGrace`, `setAutoBlink`). Checks freeze under observation, blink release, pause, power/key interactions with real key holds, checkpoint retry, ending flows. Writes screenshots to `output/`.
- `walkthrough.mjs`: dev server on 4187; `pathfind` from `src/navigation.ts` drives real W/Shift movement to the power cabinet (12,-7), archive (-11.5,7) and gate (0,13.9); fails if blocked for 5 s.
- `benchmark.mjs`: dev server on 4187; samples 100 frames in `high` then `performance` (click `#quality-menu`), prints median/p95 ms and GPU string, screenshots to `output/`.
- `production-smoke.mjs`: **production build** at `http://127.0.0.1:4188/`; asserts `window.__game` is undefined, no external requests (only 127.0.0.1/data/blob), no page errors, title -> gameplay -> pause -> resume.
- `window.__game` exists only under `import.meta.env.DEV` (`main.ts`). Do not expose it in production; `check-release` enforces this.

## Release checklist
1. `npm test` passes.
2. `npm run build` passes (type-check is part of it).
3. `node scripts/asset-manifest.mjs` if anything in `public/assets` changed; `node scripts/optimize-models.mjs` for new GLBs.
4. `npm run check:release`.
5. Dev: `npm run dev` (4187), then `node scripts/verify.mjs` and `node scripts/walkthrough.mjs`; optionally `node scripts/benchmark.mjs`.
6. Production: `npm run preview -- --port 4188` (the script pins `--strictPort 4187`; the later `--port` wins), then `node scripts/production-smoke.mjs`.
7. Deploy (Vercel static): `vercel.json` sets framework `vite`, `buildCommand: npm run build`, `outputDirectory: dist`, and headers `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`. Keep these headers. `.vercelignore` excludes `tests/`, `docs/`, `assets/source/`, `inspector/`, `output/`, `.env*`.

## Windows notes (PowerShell)
- No `tail`/`head`/`grep`: use `Select-Object -Last 20` / `-First 20` and `Select-String`. Example: `npm test 2>&1 | Select-Object -Last 30`.
- Chain with `;` (or `&&` only in PowerShell 7+). Env vars: `$env:NAME='x'`, not `NAME=x cmd`.
- The Playwright scripts need Google Chrome installed (`channel:'chrome'`) and a running server; start `npm run dev` as a background process, not in the same blocking call.
- `.env*` is git-ignored and `check-release` fails if one is tracked or untracked-but-not-ignored.
