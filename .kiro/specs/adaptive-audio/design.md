# Adaptive Audio — Design
## Systems and ownership
```
                         ┌──────────────────────────── src/recordings.ts ────────────────────────────┐
                         │ download(name)  one fetch per name, null if missing / not audio            │
                         │ decode(ctx,name) decodes a copy of the bytes for one context               │
                         └───────────▲───────────────▲───────────────▲───────────────▲───────────────┘
                                     │               │               │               │
 HorrorDirector ─ AudioMood ─▶ Soundscape ──owns──▶ Score      PrologueScore    MenuAmbience
 (src/horror.ts)   (value)     (src/audio.ts)      (src/score.ts)  (src/prologue-score.ts)  (src/menu-ambience.ts)
                               game mix, cues      beds + story    prologue sound   title sound
                               AudioContext #1     cues, same ctx  AudioContext #2  AudioContext #3
                                                   as Soundscape   (closed after)   (suspended off-title)
```
`main.ts` is the only place that connects the director to the audio: it calls `horror.update(...)`, forwards events to `Soundscape`/`Story`, and calls `sound.update(AudioMood)` once per frame in `mode === 'playing'`. `HorrorDirector` imports nothing from audio.
## `AudioMood`
```typescript
export type AudioMood = { fear: number; aware: boolean; blackout: number; running: boolean };
```
| Field | Source in `main.ts` | Source in `HorrorDirector` |
|---|---|---|
| `fear` | `horror.fear` | Eased toward `clamp(0.12 + memory * 0.7 + darkness + (running ? 0.1 : 0) - (powered ? 0.04 : 0))` with time constant 0.65 s up, 7 s down; only once `aware`. |
| `aware` | `horror.aware` | `true` after the first witnessed change (`'realization'` event) or after `reset(true)`. |
| `blackout` | `horror.blackout` | 0 in `quiet`/`warning`, ramp in `snuffing`, 1 in `dark`. |
| `running` | `moving && running` | Not used by the director for audio; passed through by `main.ts`. (The director's own `input.running` adds 0.1 to the fear target.) |
`running` is stored in the mood and is not read by any `Soundscape.update` formula; footsteps use `sound.step(running)` from `main.ts` directly.
## Event hooks (director → audio)
| Source | Where | Audio call |
|---|---|---|
| `'realization'` event | `main.ts` | `sound.realize()` (52 → 41 Hz tone, 2.8 s, plus a noise hit) and `story.onRealization()` → `score.reveal()` |
| `'warning'` event | `main.ts` | `sound.warning()` (270 Hz noise 2.1 s, 39 → 31 Hz tone 3 s), skipped while `story.inChapterOne` |
| `'dark'` event | `main.ts` | None directly. In Chapter I, `story.onDark(lightOn)` calls `score.dark(true)` |
| `horror.blackout` and `candleStrength` | `main.ts` per candle | `sound.snuff(x, z)` once per candle at strength < 0.3 |
| `story.relight` and `relightStrength` | `main.ts` per candle | `sound.noiseHit(0.28, 1250 + rand·500, 0.05, x, z)` once per candle at strength > 0.3 |
| `horror.beginTenebrae(STORY_TENEBRAE)` | `Story.update` | `score.tenebrae(STORY_TENEBRAE.darkAt)` (7.4 s) in the same update |
| `horror.holdOpening()` | `Story.start` | `score.compline(true)` |
## `Soundscape` (src/audio.ts)
Graph built in `start()`:
```
body ──────────────┐   (heartbeat, breath loops)
ambience → airFilter(lowpass 6500) ┐
reverb → wet(0.24) ────────────────┼→ master (0.72 | 0) → limiter → analyser (meter) → destination
drone (35.7/53.6/71.65 Hz, 0.009) ─┤
Score.music → wall(lowpass) ───────┘
```
- Synthesized layers: rain-like noise (high-passed, 0.11, lowered to 0.025 once `chapel-ambience` loads), drone, impulse-response reverb (3.8 s noise tail).
- Recorded layers (`SOUND_ASSETS`, 9 files): `chapel-ambience` (loop 0.4 into `ambience`), `breath-calm` and `breath-strained` (loops at 1 into `calm`/`strained`), and one-shots `stone-scrape`, `iron-gate`, `stone-shift-a/b`, `candle-snuff`, `flashlight-draw`.
- `update(mood)` per frame, with `t = ctx.currentTime` and `f = mood.fear`:
| Target | Value | Time constant |
|---|---|---|
| `body.gain` | 1 | 0.1 |
| `drone.gain` | `0.009 + (aware ? f·0.017 : 0)` | 0.7 |
| `ambience.gain` | `(1 − blackout·0.62) · (hushed ? 0.16 : 1)` | 0.65 (0.06 while hushed) |
| `airFilter.frequency` | `6500 − blackout·4400` | 0.8 |
| `calm.gain` | `aware ? 0.09·(1 − f) : 0.015` | 1.2 |
| `strained.gain` | `aware ? f^1.5·0.24 : 0` | 0.65 |
| heartbeat | when `aware` and `t ≥ nextBeat`: `heartbeat(c, body, t + 0.025, f)`; `nextBeat = t + 60/(58 + 78f) ± 0.012` | n/a |
| synth breath | when `breath-calm` loop is absent and `t ≥ nextBreath`: every `aware ? 4.7 − 2.6f : 5.4` s | n/a |
After these it calls `score.update()`, which schedules the synthesized Compline chords/chant and the organ notes for the `dark` and `matins` synth beds.
- `reset()` returns every target to its initial value (`calm 0.015`, `strained 0`, `ambience 1`, `air 6500`, `drone 0.009`), stops all tracked sources, clears scrape voices and calls `score.stopAll()`.
- `end()`, `death()` and `complete()` close the game's body mix (heartbeat and breath fade out) before their own one-shots.
- `pause()` suspends the context; `start()` resumes it. Muting ramps `master.gain`; it does not suspend. The encounter-arc spec says "audio is muted" while paused: the implementation suspends the context.
- Positional routing (`route`) is shared with `Score` through `ScoreBus.route`, so one occlusion rule (`segmentBlocked` → 1100 Hz low-pass, else 7200 Hz) applies everywhere.
- `snapshot()` is the debug read-out exposed as the `audio` field of `window.__game.snapshot()`, which `main.ts` installs only when `import.meta.env.DEV` (`ready`, `state`, `clips`, `activeVoices`, `heartbeatCount`, `bpm`, `muted`, `peak`, `rms`, `reductionDb`).
### `heartbeat(ctx, destination, time, fear)`
Exported and shared with `PrologueScore`. Two thumps: `[delay 0, weight 1, length 0.17]` and `[delay 0.16 − 0.055·fear, weight 0.58, length 0.13]`, each a sine swept `63 + 13f → 31 + 5f` Hz through a low-pass at `155 + 70f` Hz, gain `(0.105 + 0.13f)·weight` with a 14 ms attack and an exponential decay. Nodes disconnect on `onended`.
## `Score` (src/score.ts)
`Score` receives a `ScoreBus` (`ctx`, `master`, `reverb`, `noise`, `ambience`, `route`) from `Soundscape.start()`. It owns a `music` gain (0.9) → `wall` low-pass → master and a reverb send (0.55). Every cue is "recorded if present, synthesized otherwise" through one of two helpers: `file(name, level, loop, opts)` returns a gain node or `null`, and the cue's synthesized body runs on `null`.
| Concept | Detail |
|---|---|
| Recordings | `AUDIO_FILES` (28). Fetched by `Soundscape.preload()`; decoded by `Score.load()` (normalised to peak 0.85). Names starting `fx-` route to master (+ reverb unless `dry`), others to the music bus, positional cues via `bus.route`. |
| Beds | `beds: Map<'compline'|'dark'|'matins'|'vigil', { gain, stop, synth }>`. `BED_OF` maps `music-compline`, `music-dark`, `music-matins`, `music-vigil` to their key. `upgrade(name)` flips a synth bed to the recording after it decodes. |
| Mode | D Phrygian. `CHORDS` (8) and `CHANT` (4 phrases) drive the synthesized Compline; `voice()` is detuned saws through vowel formants (`FORMANTS`), `organ()` uses `organWave`. |
| Determinism | A private linear-congruential `rng` seeded with 1889 drives the synthesized variation. |
| Cue → trigger | `compline` (story start, cut on lamp death), `tenebrae(darkAt)`, `dark`, `matins`, `reveal`, `powerOn`, `clockStart/Tick/Chime`, `oilPickup`, `phonograph`, `lastCylinder`, `keys`, `paper`, `pageTurn`, `strepitus`, `windlass`, `lampLight`, `light`, `vigil`, `lauds`, `birds`, `pen`, `passingBell`, `crypt`, `crowd`, `gateSlam`, `thunder`, `windGust`, `lampGutter`. Triggers are in `src/story.ts`; `crypt(player.y < 0.5)` is called each frame from `main.ts`. |
| Bed hand-over | `matins(true)` ends `dark`; `vigil(true)` ends `dark` and `matins`; `strepitus()` clears all beds; `stopAll()` clears beds and tracked nodes. |
| Low-pass `wall` | Re-targeted per cue so the music's brightness follows the scene (see REQ-AA05.9). |
The score is driven by the story, not by the director's `fear`. The director only influences it indirectly through the story beats that the director's events trigger (`onRealization`, `onDark`).
## `PrologueScore` (src/prologue-score.ts)
Own context, own limiter, own long reverb (5 s impulse). The prologue calls `set(mood)` per card. Everything is generated by a 50 ms scheduler with a 0.25 s lookahead (`schedule`): lullaby notes (`LULLABY`, 22 notes, `BEAT_SECONDS` 0.44), a ticking clock (`fx-clock-tick` or a noise tick), and heartbeats (`heartbeat()` with `fear` derived from the BPM). `blink(moved)` and `reveal(delay)` are one-shots; `silence()` and `impact()` bracket the last card; `close(fade)` fades the output and closes the context. Recordings: `RECORDINGS` (8): `music-dark`, `music-vigil`, `music-reveal`, `stone-shift-a`, `stone-shift-b`, `fx-clock-tick`, `breath-calm`, `fx-strepitus`.
## `MenuAmbience` (src/menu-ambience.ts)
See `.kiro/specs/prologue-and-story/design.md`. Relevant to audio: its context is created lazily on a user gesture, is suspended 1.25 s after it stops being audible, and its normalisation matches `Soundscape`'s formula.
## Recordings (src/recordings.ts)
`downloads: Map<string, Promise<ArrayBuffer | null>>`. `download` returns `null` for non-OK responses and for responses whose `content-type` lacks `audio`, because the Vite dev server answers a missing file with HTML. `decode` runs `ctx.decodeAudioData(bytes.slice(0))` and returns `null` on any error. Shared by `Soundscape`, `Score`, `PrologueScore` and `MenuAmbience`; the prologue and the game therefore download each file once.
## Why the design holds
- The director is pure state; audio is a read-only observer. `HorrorDirector` already has headless tests, so the contract (`fear`, `aware`, `blackout`, `bpm`) is tested at its source.
- Every recording is optional; the game never waits on one. A missing file costs fidelity, never function.
- A context per concern keeps the prologue's silence (`silence()`) and the title's suspension from touching the game's mix.
## Test strategy
- Headless and pure: `HorrorDirector` (`bpm`, `blackout`, `fear`, events), `candleStrength`/`relightStrength`, `download`/`decode` with a stubbed `fetch` and a stub context object, `AUDIO_FILES`/`SOUND_ASSETS` consistency, and `Soundscape` methods that no-op without a context (`update`, `snapshot`, `reset`, `mute`).
- The graph and mix values (REQ-AA02..AA04, AA07, AA09) need a real `AudioContext`. They are covered by manual verification tasks, with `Soundscape.snapshot()` as the read-out. Extracting the target formulas into a pure function (for example `moodTargets(mood)`) would make them testable; that is a code change and needs owner approval, so `tasks.md` marks it optional.
