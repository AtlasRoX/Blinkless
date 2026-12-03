# Adaptive Audio — Requirements
## Overview
Blinkless has four audio systems, each owning its own `AudioContext`: the game soundscape (`Soundscape` in `src/audio.ts`) with its music and story cues (`Score` in `src/score.ts`), the prologue's sound (`PrologueScore` in `src/prologue-score.ts`), and the title ambience (`MenuAmbience` in `src/menu-ambience.ts`). Recordings are fetched and decoded through `src/recordings.ts`. The game's mix reacts to the `HorrorDirector` in `src/horror.ts` through a small value object, `AudioMood`. This spec documents the existing behaviour. The title ambience is also covered by `.kiro/specs/prologue-and-story/`.
## Requirements
### REQ-AA01 Director state drives the mix, one way
**User story:** As a player, I want the sound to tighten as the danger and the dark grow, so that I can feel the encounter without a HUD.
**Acceptance criteria**
1. `HorrorDirector` SHALL contain no audio, rendering or DOM dependencies; audio SHALL read its state and SHALL NOT write to it.
2. WHEN `mode === 'playing'`, THEN `main.ts` SHALL call `sound.update({ fear: horror.fear, aware: horror.aware, blackout: horror.blackout, running: moving && running })` once per frame, after `horror.update(...)`.
3. WHILE `mode` is not `'playing'`, THEN `sound.update` SHALL NOT be called from the frame loop.
4. `Soundscape.update(mood)` SHALL store the mood in `this.mood` before it checks the context, so `snapshot()` reports the latest mood even when no context exists.
5. IF `this.ctx` is `null` or `ctx.state !== 'running'`, THEN `Soundscape.update` SHALL return without scheduling any audio.
6. `HorrorDirector.blackout` SHALL be 1 in phase `'dark'`, `clamp((openingClock - timing.snuffAt) / (timing.darkAt - timing.snuffAt))` in phase `'snuffing'`, and 0 otherwise.
7. `HorrorDirector.bpm` SHALL be 0 when `aware` is `false` and `Math.round(58 + fear * 78)` otherwise.
### REQ-AA02 Heartbeat
**User story:** As a player, I want to hear my own heartbeat only once I have understood the threat.
**Acceptance criteria**
1. WHILE `mood.aware` is `false`, THEN `Soundscape.update` SHALL NOT schedule a heartbeat.
2. WHILE `mood.aware` is `true` AND `ctx.currentTime >= nextBeat`, THEN it SHALL call `heartbeat(ctx, body, t + 0.025, fear)` and increment `heartbeatCount`.
3. The next beat SHALL be scheduled at `t + 60 / (58 + fear * 78)` plus a jitter of at most ±0.012 s, so the beat interval agrees with `HorrorDirector.bpm`.
4. `heartbeat` SHALL schedule two low-pass sine thumps per call: one at `time` (weight 1, length 0.17 s) and one at `time + 0.16 - fear * 0.055` (weight 0.58, length 0.13 s).
5. Each thump SHALL sweep from `63 + fear * 13` Hz to `31 + fear * 5` Hz, through a low-pass at `155 + fear * 70` Hz, with a peak gain of `(0.105 + fear * 0.13) * weight`, and SHALL disconnect its nodes on `onended`.
6. `Soundscape.reset()` SHALL set the mood to `{ fear: 0, aware: false, blackout: 0, running: false }`, `nextBeat` to 0 and `heartbeatCount` to 0.
7. `Soundscape.snapshot().bpm` SHALL be 0 when the stored mood is not aware, and `Math.round(58 + 78 * fear)` otherwise.
### REQ-AA03 Fear mix: breath and drone
**User story:** As a player, I want the room to sound calmer when I am safe and strained when I am afraid.
**Acceptance criteria**
1. WHEN `Soundscape.update` runs with a running context, THEN it SHALL set these targets with `setTargetAtTime`:
   - `drone` gain to `0.009 + (aware ? fear * 0.017 : 0)`, time constant 0.7 s;
   - `calm` (breath-calm) gain to `aware ? 0.09 * (1 - fear) : 0.015`, time constant 1.2 s;
   - `strained` (breath-strained) gain to `aware ? fear^1.5 * 0.24 : 0`, time constant 0.65 s.
2. WHEN the recording `breath-calm` is not loaded as a loop, THEN the synthesized breath (`breath(fear, aware)`) SHALL play at an interval of `4.7 - fear * 2.6` s when aware and 5.4 s when not.
3. The synthesized breath SHALL last `2.9 - fear * 1.5` s when aware and 3.4 s when not.
4. `film.uniforms.stress` SHALL be set from `horror.fear` every frame (outside the audio code) so the mix and the visual stress share the same value.
### REQ-AA04 Blackout mix
**User story:** As a player, I want the room tone to be swallowed as the candles die.
**Acceptance criteria**
1. WHEN `mood.blackout` rises, THEN the ambience gain target SHALL be `1 - blackout * 0.62` (time constant 0.65 s).
2. WHEN `mood.blackout` rises, THEN the ambience low-pass SHALL target `6500 - blackout * 4400` Hz (time constant 0.8 s).
3. WHEN `horror.blackout > 0`, a candle is not yet in the `snuffed` set AND `candleStrength(candle.z, horror.blackout) < 0.3`, THEN `main.ts` SHALL call `sound.snuff(x, z)` exactly once for that candle (the candle index is then added to `snuffed`).
4. `Soundscape.snuff` SHALL play the recording `candle-snuff` at volume 0.38 and a playback rate of `0.92` to `1.08`, and SHALL fall back to a noise hit when the recording is not loaded.
5. WHEN the director emits `'warning'` AND the story is not in Chapter I, THEN `main.ts` SHALL call `sound.warning()`.
6. WHEN the director emits `'realization'`, THEN `main.ts` SHALL call `sound.realize()` and `story.onRealization()`, which plays the `Score.reveal()` cue.
7. `Soundscape.reveal()` SHALL ignore a second call made less than 8 s after the previous one.
8. WHEN `Soundscape.hush(seconds)` is called, THEN the ambience gain SHALL be multiplied by 0.16 (time constant 0.06 s) until `ctx.currentTime` passes `hushUntil`.
### REQ-AA05 Music beds follow the story, not the director
**User story:** As a player, I want the music to change at story moments, so that each chapter has its own sound.
**Acceptance criteria**
1. `Score` SHALL hold at most one bed per key (`compline`, `dark`, `matins`, `vigil`) in its `beds` map, and a second request for a bed that is already on SHALL do nothing.
2. WHEN `score.matins(true)` is called, THEN the `dark` bed SHALL be turned off first; WHEN `score.vigil(true)` is called, THEN the `dark` and `matins` beds SHALL be ended first.
3. WHEN `score.strepitus()` is called, THEN every bed SHALL be stopped at once (time constant 0.03 s) and the bed map SHALL be cleared.
4. `Score.stopAll()` SHALL stop the windlass, every bed and every tracked node, and SHALL reset the music low-pass `wall` to 2400 Hz.
5. `Soundscape.reset()` SHALL call `score.stopAll()`, so a restart never leaves a bed from the previous run playing.
6. WHEN a recording backs a bed (`BED_OF`: `music-compline`, `music-dark`, `music-matins`, `music-vigil`) and decodes after the bed started in its synthesized form, THEN `Score.upgrade(name)` SHALL replace the synthesized bed with the recording.
7. `Score.tenebrae(darkAt)` SHALL place the recording `music-tenebrae` so that its peak (`TENEBRAE_PEAK`, 6.62 s) lands at `darkAt`, starting after `max(0, darkAt - 6.62)` seconds, with the impact at `t + darkAt`.
8. WHEN the story begins Tenebrae, THEN `Story.update` SHALL call `horror.beginTenebrae(STORY_TENEBRAE)` and `score.tenebrae(STORY_TENEBRAE.darkAt)` in the same update, with `STORY_TENEBRAE.darkAt` equal to 7.4.
9. The music low-pass `wall` SHALL be set per cue: `compline` 4200 Hz (recorded) or 1500 Hz (synth), `tenebrae` 5200, `dark` 900, `matins` 3600, `vigil` 2600, `light` 3200.
### REQ-AA06 Recordings with synthesized fallback
**User story:** As a developer, I want every cue to sound even when its recording is missing.
**Acceptance criteria**
1. `download(name)` SHALL fetch `/assets/<name>.mp3` at most once per name and return the same promise for repeat calls.
2. IF the response is not `ok`, OR its `content-type` does not include `audio`, OR the fetch throws, THEN `download` SHALL resolve to `null` (a dev server answers a missing file with HTML).
3. `decode(ctx, name)` SHALL decode a copy of the bytes (`bytes.slice(0)`), because `decodeAudioData` detaches its input, so the same download can be decoded by several contexts.
4. IF the bytes are `null` or decoding throws, THEN `decode` SHALL resolve to `null`.
5. `AUDIO_FILES` in `src/score.ts` SHALL list 28 recordings, and `SOUND_ASSETS` in `src/audio.ts` SHALL list 9; `Soundscape.preload()` SHALL start downloads for both lists once, even if called repeatedly.
6. WHEN a recording is missing, THEN each `Score` cue SHALL use its synthesized implementation (for example `file('music-reveal', ...)` returns `null`), and `Soundscape` cues SHALL fall back to `noiseHit` or `tone`.
7. Recordings SHALL be normalised on decode: `Soundscape` and `MenuAmbience` to `min(32, 0.14 / rms, 0.92 / peak)`, `Score` and `PrologueScore` to `0.85 / peak`.
### REQ-AA07 Spatial cues
**User story:** As a player, I want sounds to come from where things are, and to be muffled by walls.
**Acceptance criteria**
1. `Soundscape.listener(x, z, dx, dz)` SHALL set the listener position to `(x, 1.68, z)` and the forward vector to `(dx, 0, dz)` with up `(0, 1, 0)`, and `main.ts` SHALL call it every frame from the player's position and view direction.
2. A positional cue SHALL use an HRTF panner with `distanceModel = 'inverse'`, `refDistance = 2`, `maxDistance = 26` and `rolloffFactor = 1.1`.
3. WHEN `segmentBlocked(listenerPosition, sourcePosition)` is `true`, THEN the cue's low-pass SHALL be 1100 Hz; otherwise 7200 Hz.
4. A cue with no position SHALL connect directly to the master gain.
5. `Soundscape.scrape(x, z, id)` SHALL alternate between `stone-shift-a` and `stone-shift-b` at volume 0.65 and rate `0.9` to `1.09`, fall back to `stone-scrape` at 0.48, then to a noise hit; and a new scrape with the same `id` SHALL stop the previous voice.
### REQ-AA08 Lifecycle: start, pause, mute, end
**User story:** As a player, I want pause, mute and the endings to behave predictably.
**Acceptance criteria**
1. `Soundscape.start()` SHALL create the context once; WHEN a context already exists, THEN it SHALL only call `ctx.resume()`.
2. The master gain SHALL be 0.72, or 0 when `muted`, behind a compressor with threshold −12 dB, knee 15, ratio 5, attack 0.004 s, release 0.24 s.
3. WHEN `main.ts` pauses (Escape, pointer-lock loss or `visibilitychange` to hidden), THEN it SHALL call `sound.pause()`, which suspends the context; `resume()` SHALL call `sound.start()`.
4. `Soundscape.mute(value)` SHALL set `muted` and ramp the master gain to 0 or 0.72 (time constant 0.06 s); `toggleSound` SHALL call `menuSound.mute(...)` with the same value.
5. WHEN the player is caught, THEN `sound.death()` SHALL run `end()` and a noise hit at 560 Hz (0.85 s, volume 0.48) and a falling tone from 105 Hz to 25 Hz (1.6 s).
6. WHEN the player wins, THEN `sound.complete()` SHALL run `end()` and three held tones of 110, 164.81 and 220 Hz (4 s each).
7. `Soundscape.end()` SHALL drop the body gain to 0 (time constant 0.2 s), the drone to 0.007 and stop every scrape voice.
8. `Soundscape.snapshot()` SHALL return `ready`, `state`, `clips`, `activeVoices`, `heartbeatCount`, `bpm`, `muted`, `peak`, `rms` and `reductionDb`, and SHALL NOT throw when no context exists.
9. WHEN the page exits to the title (`title()`), THEN `sound.pause()` SHALL run and the title ambience SHALL be re-activated by `updateMenuSound()` if no story is being told.
### REQ-AA09 Prologue score
**User story:** As a player, I want the prologue's sound to follow each card and to fall silent before the last one.
**Acceptance criteria**
1. `PrologueScore` SHALL create its own context and output chain (limiter threshold −10 dB, ratio 6; master `MASTER_LEVEL` 0.85, or 0 when constructed `muted`).
2. `PrologueScore.set(mood)` SHALL apply only the keys present in the argument and SHALL merge them into its stored mood.
3. WHEN `mood.box` goes from 0 to a non-zero value, THEN the lullaby SHALL restart at note 0, 0.35 s later.
4. WHEN `mood.box` is 2, THEN each scheduled note SHALL reduce `wind` by 0.018 down to a floor of 0.3; the note length SHALL be multiplied by `1 + (1 - wind) * 1.6`, each note SHALL be flattened by `slack * 110` cents (plus a random ±5 cents), and WHEN `slack > 0.35` a note SHALL be skipped with probability 0.18.
5. The scheduler SHALL run every 50 ms and schedule notes, ticks (every 1 s, alternating rate 1 and 0.93) and heartbeats up to 0.25 s ahead of `ctx.currentTime`.
6. WHEN `mood.heart` is set, THEN heartbeats SHALL repeat every `60 / heart` s using `heartbeat()` from `src/audio.ts` with `fear = clamp((heart - 58) / 78)`.
7. WHEN `mood.bed` changes, THEN the other bed SHALL fade out (2.5 s) and the new one SHALL start at `BED_LEVEL` (`dark` 0.3, `vigil` 0.34) with a 3 s fade-in; a bed whose recording has not decoded SHALL start when it does.
8. `silence()` SHALL reset the mood to `{ box: 0, tick: false, breath: false, heart: 0, bed: null }`, ramp the music bus to 0 (time constant 0.015 s) and the reverb return to 0 (0.05 s).
9. `impact()` SHALL restore the reverb return to 0.5, play `fx-strepitus` (or noise), a 58 Hz sine falling to 26 Hz, then a `blink({ near: 1 })`, and 0.9 s later set the `dark` bed.
10. `blink(moved)` SHALL always play a short noise tick; WHEN `moved` is not `null`, THEN it SHALL play a stone shift with `level = 0.12 + near * 0.5`, a low-pass of `700 + near² * 7000` Hz, a reverb send of `0.5 - near * 0.3`, a pan clamped to ±0.9 and a playback rate of `0.84 + near * 0.14`.
11. `close(fade)` SHALL set the output gain to 0 with time constant `fade / 4`, wait `fade * 1000 + 200` ms, clear the scheduler, remove its `visibilitychange` listener and close the context; a second call SHALL do nothing.
12. WHILE the document is hidden, THEN `PrologueScore` SHALL suspend its context; WHEN visible again, THEN it SHALL resume.
## Acceptance criteria
- Heartbeat, breath and drone follow `fear` and `aware` as stated; there is no heartbeat before `aware`.
- The ambience dims and darkens as `blackout` rises 0 to 1; each candle snuffs once.
- With every `.mp3` removed from `public/assets`, the game still starts and every cue plays in synthesized form.
- Pause suspends all game audio; resume restores it; mute silences both the game and the title ambience.
- `npm test` passes, including regression tests added by `tasks.md`; none of them uses a browser, WebGL or the Web Audio API.
