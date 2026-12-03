---
inclusion: fileMatch
fileMatchPattern: "src/audio.ts,src/score.ts,src/prologue-score.ts,src/menu-ambience.ts,src/recordings.ts,scripts/elevenlabs-audio.mjs,scripts/wax-cylinder.mjs"
---
# Blinkless — Audio, Score & Recordings
This file loads when you edit the audio system. Four independent `AudioContext` users exist: the in-game `Soundscape`, the `Score` it owns, the title-screen `MenuAmbience`, and the prologue's `PrologueScore`.

## Recordings (`src/recordings.ts`)
- `download(name)` fetches `/assets/NAME.mp3` once (cached in a `Map`). Returns `null` if the response is not `ok` or its content-type lacks `audio` (the dev server answers a missing file with HTML).
- `decode(ctx, name)` decodes a copy (`bytes.slice(0)`) because `decodeAudioData` detaches its input. Returns `null` on any failure.
- Files live in `public/assets/*.mp3`. Raw sources and ElevenLabs receipts live in `assets/source/`.

## Soundscape (`src/audio.ts`)
- `SOUND_ASSETS` lists the core recordings (chapel-ambience, stone-scrape, iron-gate, breath-calm/strained, stone-shift-a/b, candle-snuff, flashlight-draw). `heartbeat(c, destination, time, fear)` is an exported synthesized double thump, also used by the prologue.
- Lifecycle: `preload()` (called at load, `main.ts`), `start()` (creates the context on first call, otherwise `resume()`), `pause()` (`ctx.suspend()`), `reset()`, `update(mood: AudioMood)`, `end()`, `mute(value)`.
- `AudioMood = { fear, aware, blackout, running }`. `main.ts` calls `sound.update(...)` each frame and `sound.listener(x, z, dx, dz)` to move the Web Audio listener (eye height 1.68).
- Graph: sources -> `master` -> `limiter` (DynamicsCompressor) -> `meter` (Analyser) -> destination. A generated convolver `reverb` feeds a wet gain.
- One-shots: `noiseHit`, `tone`, `clip(name, volume, x?, z?, rate?, id?)`, `scrape`/`stopScrape`, `step`, `gate`, `blink`, `switch`, `flashlight`, `snuff`, `hush`, `warning`, `realize`, `reveal`, `death`, `complete`. `snapshot()` reports state for debugging.
- Every recording has a synthesized fallback (for example `gate()` falls back to `switch()`); the game must stay playable with no mp3 present.

## Rules to keep
1. **Positional sound goes through `route()`**: `PannerNode` with `panningModel='HRTF'`, `distanceModel='inverse'`, `refDistance 2`, `maxDistance 26`. A lowpass drops to 1100 Hz when `segmentBlocked(listener, source)` (from `world.ts`) is true, otherwise 7200 Hz. `Score` receives the same `route` through `ScoreBus`.
2. **User-gesture unlock.** Never construct or resume a context outside a click/key handler or code reached from one. `start()` runs from `start()`/`resume()` in `main.ts`; `PrologueScore.unlock()` is called from a gesture; `MenuAmbience` listens for `pointerdown`/`keydown` (capture) and checks `navigator.userActivation?.hasBeenActive`.
3. **No per-frame allocation in `update()`.** It only calls `setTargetAtTime` on existing gain/filter nodes. Create nodes only on events (heartbeat, breath, one-shots) and disconnect them in `onended` (see `heartbeat`, `noiseHit`, `clip`). Track live sources in `sources` so `reset()` can stop them.
4. **Pausing:** `update()` returns early unless `ctx.state==='running'`.
5. **Clip loudness:** recordings are normalized on decode (RMS target 0.14, peak cap 0.92, gain cap 32). Do the same for any new recording (`menu-ambience.ts` has its own `normalize`).
6. **Determinism:** use the seeded `random()` from `world.ts` (`rng`) or the seeded LCG in `Score`; avoid `Math.random` in the soundscape (`MenuAmbience` uses it only for cosmetic timing).
7. Master level is 0.72 (`mute()` ramps to 0 with `setTargetAtTime`).

## Score (`src/score.ts`)
- `new Score(bus: ScoreBus)`, with `ScoreBus = { ctx, master, reverb, noise, ambience, route }`. Held as `Soundscape.score`; constructor starts `load()`.
- Every cue plays its `/assets` recording if present, else a synthesis. `AUDIO_FILES` is the full list of recordings; `Soundscape.preload()` downloads them all.
- Beds (loops): `compline(on, cut?)`, `dark(on)`, `matins(on)`, `vigil(on)`, plus `crypt(on)`, `crowd(on)`, `birds(on)`, `windlass(on, x, y, z)`. Music cues: `tenebrae(darkAt)`, `reveal()`, `light()`, `lauds()`. Effects: `gateSlam`, `thunder`, `windGust`, `lampGutter`, `powerOn`, `clockStart/Tick/Chime`, `oilPickup`, `phonograph`, `lastCylinder`, `passingBell`, `pageTurn`, `keys`, `paper`, `pen`, `strepitus`, `lampLight`. `update()` runs per frame; `stopAll()` on reset.
- Mode is D Phrygian (`CHORDS`, `CHANT`, organ `PeriodicWave`); `TENEBRAE_PEAK = 6.62` s is the reversed recording's peak.

## Prologue score (`src/prologue-score.ts`)
- `new PrologueScore(muted)` owns its own context, limiter and reverb (created by `prologue.ts` via `audio.score ??= ...`). API: `unlock()`, `set(PrologueMood)`, `blink(moved|null)`, `reveal(delay)`, `silence()`, `impact()`, `async close(fade)`.
- `PrologueMood = { box: 0|1|2, tick, breath, bed: 'dark'|'vigil'|null, heart }`. The music-box `LULLABY` is in D with one deliberately wrong E flat; `BEAT_SECONDS = 0.44`.
- `close()` fades, clears its timer and `visibilitychange` listener, and closes the context so the game's soundscape gets the device.

## Menu ambience (`src/menu-ambience.ts`)
- `setActive(bool)`, `mute(bool)`. Fades in on first gesture while the title is shown; suspends the context after the fade-out so it does not compete with the game. Hidden tabs are silent.

## Asset scripts
- `scripts/elevenlabs-audio.mjs`: needs `ELEVENLABS_API_KEY` in `.env` (never commit). Writes `public/assets`; only missing files unless `--force`. Run `node --env-file=.env scripts/elevenlabs-audio.mjs [name] [--force]`.
- `scripts/wax-cylinder.mjs <name>`: needs `ffmpeg` on PATH; reads `assets/source/<name>-raw.mp3`, writes `public/assets/<name>.mp3`.
- After changing `public/assets`, regenerate the manifest: `node scripts/asset-manifest.mjs`.
