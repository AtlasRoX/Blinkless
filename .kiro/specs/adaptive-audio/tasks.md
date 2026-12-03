# Adaptive Audio — Tasks
All automated tests use `node:test` and `node:assert/strict` only and run headless: `node --import tsx --test tests/<file>.test.ts`. They must not need a browser, WebGL or a real `AudioContext`. Where a module needs `fetch`, `document` or an audio context, the test passes a plain stub object. Behaviour that needs the real Web Audio graph is covered by manual verification tasks.
## Task 1: Confirm the existing baseline
- [ ] Run `npm test` and confirm all existing tests pass, in particular the `HorrorDirector` tests in `tests/horror.test.ts` (`'fear rises quickly on seeing a close threat and recovers gradually'`, `'proximity alone does not give away an angel or start the heartbeat'`, `'unseen proximity cannot act as a heartbeat radar through walls'`, `'candles extinguish from the altar to the entrance and never relight mid-wave'`).
- [ ] Run `npm run build` and confirm zero TypeScript errors.
## Task 2: Regression tests for the director values the mix reads (REQ-AA01, AA02.7)
Add to `tests/horror.test.ts` (or a new `tests/audio-mood.test.ts`), importing from `../src/horror.ts`.
- [ ] Add regression test: a fresh `HorrorDirector` has `bpm === 0` and `blackout === 0`.
- [ ] Add regression test: after the first witnessed change (`'realization'`), `aware` is `true` and `bpm === Math.round(58 + fear * 78)` for the current `fear`.
- [ ] Add regression test: `bpm` stays within 58..136 for every `fear` reachable by repeated updates with a close observed active angel.
- [ ] Add regression test: `reset(true)` gives `aware === true`, `fear === 0.25`, `bpm === Math.round(58 + 0.25 * 78)` (78) and `blackout === 1`.
- [ ] Add regression test: `blackout` is 0 in `'warning'`, rises monotonically from 0 to 1 across `'snuffing'`, and is exactly 1 in `'dark'` (default timing and `STORY_TENEBRAE`).
- [ ] Add regression test: with `holdOpening()`, no `beginTenebrae` and no angels in the input, `blackout` stays 0 and no event fires for any elapsed time (the audio's Compline bed is never cut by a stray blackout).
## Task 3: Regression tests for `download` and `decode` (REQ-AA06)
Create `tests/recordings.test.ts`. Replace `globalThis.fetch` with a stub for each case and restore it afterwards. Use a unique recording name per test, because `downloads` is a module-level cache.
- [ ] Add regression test: `download('a')` calls `fetch('/assets/a.mp3')` once for two calls and returns the same promise object.
- [ ] Add regression test: `download` resolves to `null` when the stub returns `{ ok: false }`.
- [ ] Add regression test: `download` resolves to `null` when the stub returns `ok: true` with `content-type: text/html` (dev server fallback).
- [ ] Add regression test: `download` resolves to the `ArrayBuffer` when `ok` is `true` and the content type is `audio/mpeg`.
- [ ] Add regression test: `download` resolves to `null` when `fetch` rejects.
- [ ] Add regression test: `decode` with a stub context decodes a copy: two calls for the same name pass two different `ArrayBuffer` objects to `decodeAudioData`, neither the cached original.
- [ ] Add regression test: `decode` resolves to `null` when the download is `null`, and when `decodeAudioData` rejects.
## Task 4: Regression tests for the recording lists (REQ-AA06.5)
Create `tests/audio-assets.test.ts`. Import `AUDIO_FILES` from `../src/score.ts` and `SOUND_ASSETS` from `../src/audio.ts`.
- [ ] Add regression test: `AUDIO_FILES.length` is 28 and has no duplicates.
- [ ] Add regression test: `SOUND_ASSETS.length` is 9 and has no duplicates.
- [ ] Add regression test: every `AUDIO_FILES` name starts with `music-`, `fx-` or `vo-`, and every `SOUND_ASSETS` name contains no `/` or `.`.
- [ ] Add regression test: the file names that `BED_OF` references (`music-compline`, `music-dark`, `music-matins`, `music-vigil`) are all in `AUDIO_FILES`, and every name `PrologueScore` and `MenuAmbience` request through `decode` and that is not synthesized-only is in `AUDIO_FILES` or `SOUND_ASSETS` (check the lists in `src/prologue-score.ts` `RECORDINGS` and `src/menu-ambience.ts` `CLIPS` against them, exporting the constants if a test needs them; the export is a one-word change and needs approval).
- [ ] Add regression test: every name in `AUDIO_FILES` and `SOUND_ASSETS` that has a file in `public/assets/<name>.mp3` is also listed in `ASSET_MANIFEST.json` (read both with `node:fs`; skip names without a file, since a missing recording is allowed).
## Task 5: Regression tests for `Soundscape` without a context (REQ-AA01.4-5, AA02.6-7, AA08.4, AA08.8)
Create `tests/soundscape.test.ts`. Import `Soundscape` and `heartbeat` from `../src/audio.ts`. No context is created, so no audio API is touched.
- [ ] Add regression test: `new Soundscape().snapshot()` returns `ready: false`, `bpm: 0`, `heartbeatCount: 0`, `muted: false`, empty `clips`, and does not throw.
- [ ] Add regression test: after `update({ fear: 0.5, aware: true, blackout: 0, running: false })`, `snapshot().bpm` equals `Math.round(58 + 78 * 0.5)` (97), and `update` does not throw with no context.
- [ ] Add regression test: after `update({ fear: 0.9, aware: false, ... })`, `snapshot().bpm` is 0.
- [ ] Add regression test: `reset()` returns `snapshot().bpm` to 0 and `heartbeatCount` to 0 after an aware update.
- [ ] Add regression test: `mute(true)` sets `muted: true` and `mute(false)` sets it back, without a context.
- [ ] Add regression test: the public cues `gate`, `blink`, `switch`, `flashlight`, `snuff`, `warning`, `realize`, `reveal`, `death`, `complete`, `scrape`, `step`, `hush`, `end` and `stopScrape` do not throw when called without a context.
- [ ] Add regression test: `clip('missing', 1)` returns `false` without a context.
## Task 6: Regression test for `heartbeat` with a stub context (REQ-AA02.4-5)
In `tests/soundscape.test.ts`, pass a hand-written stub as the `BaseAudioContext` that records `createOscillator`, `createGain` and `createBiquadFilter` calls and the `setValueAtTime`/`linearRampToValueAtTime` arguments.
- [ ] Add regression test: `heartbeat(stub, dest, 10, 0)` creates exactly two oscillators, started at 10 and 10.16.
- [ ] Add regression test: with `fear = 1` the second oscillator starts at `10 + 0.16 - 0.055` (10.105) and the first oscillator's start frequency is 76 Hz and end frequency 36 Hz.
- [ ] Add regression test: the low-pass frequency is `155` at `fear = 0` and `225` at `fear = 1`, and the first thump's peak gain is `0.105` at `fear = 0` and `0.235` at `fear = 1`.
- [ ] Add regression test: each oscillator is stopped at `start + length + 0.02`, and its `onended` handler disconnects the oscillator, filter and gain.
## Task 7: Optional extraction of the mix formulas (needs owner approval)
- [ ] Ask the owner whether the target formulas in `Soundscape.update` may move into an exported pure function, for example `moodTargets(mood: AudioMood, hushed: boolean)` returning `{ drone, ambience, airFilter, calm, strained, beatInterval, breathInterval }`, with `update` calling it. Do not change `src/audio.ts` before approval, and keep the behaviour identical.
- [ ] If approved, add regression tests: `drone` equals `0.009` unaware and `0.009 + fear * 0.017` aware; `calm` equals `0.015` unaware and `0.09 * (1 - fear)` aware; `strained` is 0 unaware and `fear ** 1.5 * 0.24` aware; `ambience` equals `1 - blackout * 0.62` (times 0.16 when hushed); `airFilter` equals `6500 - blackout * 4400`; `beatInterval` equals `60 / (58 + fear * 78)`, and equals `60 / horror.bpm` for the same fear.
## Task 8: Manual verification of the fear and blackout mix (REQ-AA01 to AA04)
Use a dev build (`npm run dev`, localhost:4187) and `window.__game.snapshot().audio`, which exists only when `import.meta.env.DEV`.
- [ ] Start a fresh run. While `horror.aware` is `false`, confirm `audio.bpm === 0`, `heartbeatCount` does not grow, and no heartbeat is audible, even next to an angel you have not seen move.
- [ ] Look at an angel, look away, return: the change fires `'realization'`. Confirm the `realize` tone plays, the `reveal` music cue plays once, `heartbeatCount` starts to grow and `audio.bpm` matches `window.__game.snapshot().horror.bpm`.
- [ ] Approach an angel while watching it: heartbeat gets faster and louder, the calm breath fades and the strained breath rises. Retreat: it recovers over several seconds (fear falls with a 7 s time constant).
- [ ] Observe the blackout in Chapter I: the room tone dims and loses treble as the candles go out; each candle snuffs once with a positional sound, altar first; the low drone rises with fear.
- [ ] Use the `hush` moment (lamp dies): the room tone drops to about 16% for 2.4 s, then returns.
- [ ] Restart after a capture (checkpoint) and after a menu restart: the previous heartbeat, breath and music beds do not carry over; `heartbeatCount` is 0 after a full reset.
## Task 9: Manual verification of the music beds and cues (REQ-AA05, AA06)
- [ ] Play from the start: Compline plays until the lamp dies, cuts to silence, then the Tenebrae cluster lands on the impact exactly as the last candle goes out (7.4 s after the hush ends).
- [ ] After the blackout the `dark` bed plays; after power returns the `matins` bed replaces it; picking up the light after the Strepitus stops every bed dead, then `dark` returns; the vigil replaces both; first light plays `lauds`.
- [ ] Repeat the run with the Network tab blocking `*.mp3` (or with files removed from `public/assets`): every cue still plays in its synthesized form, nothing throws, and `audio.clips` is empty.
- [ ] With the network throttled, start the game before the recordings decode: Compline begins synthesized and switches to the recording once it arrives (REQ-AA05.6), without doubling.
- [ ] Walk behind a wall from a ticking clock or a scraping angel: the sound gets muffled (low-pass about 1.1 kHz) and returns to full when in line of sight.
## Task 10: Manual verification of lifecycle and the prologue score (REQ-AA08, AA09)
- [ ] Press Escape mid-encounter: all game audio stops (context suspended); resume brings it back and continues the heartbeat. Alt-tab away: same.
- [ ] Toggle SOUND OFF in the title menu and in the pause menu: game audio and the title ambience both go silent; toggling back restores both.
- [ ] Be caught: confirm the `death` hit and the falling tone, and that heartbeat and breath fade out. Win: confirm the three long tones and the quiet bed.
- [ ] Play the prologue with headphones: the music box on card 1, silence of the box on "Don’t blink." (card 6), the clock and breathing from card 7, the dark drone from card 8, the heartbeat rising from 60 to 96 BPM across cards 10 to 12, the lullaby returning out of tune on card 12, total silence for about a second before the last card, then one heavy impact.
- [ ] Enter the prologue with sound muted (`muted: true`): nothing is audible. Hide the tab mid-prologue: sound stops and resumes when you return.
- [ ] Press Escape mid-prologue: the sound fades in 0.6 s and the context is released (no sound after the title returns, except the title ambience).
## Task 11: Final checks
- [ ] `npm test` passes, including the new `tests/recordings.test.ts`, `tests/audio-assets.test.ts`, `tests/soundscape.test.ts` and the added `HorrorDirector` cases.
- [ ] `npm run build` passes with zero TypeScript errors.
- [ ] `npm run check:release` passes.
