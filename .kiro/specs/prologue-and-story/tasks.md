# Prologue and Story — Tasks
All automated tests use `node:test` and `node:assert/strict` only, run headless with `node --import tsx --test tests/<file>.test.ts`, and stub browser globals (`localStorage`, `document`) where a module touches them. No test may need a browser, WebGL or an `AudioContext`.
## Task 1: Confirm the existing baseline
- [ ] Run `npm test` and confirm all existing tests pass, in particular `tests/horror.test.ts` `'story mode holds the opening until the lamp dies, then runs the slower Tenebrae'` and `tests/vigil.test.ts` `'the vigil is fair: balanced eyes reach Lauds, a favoured side does not save the other'` (it imports `LAUDS_AT` from `src/story.ts`).
- [ ] Run `npm run build` and confirm zero TypeScript errors.
## Task 2: Regression tests for the "seen" flag (REQ-PS01)
Create `tests/prologue.test.ts`. Import `prologueSeen` from `../src/prologue.ts`; set `globalThis.localStorage` to a stub before each case and delete it afterwards.
- [ ] Add regression test: `prologueSeen` returns `false` when the stub has no `blinkless:prologue-seen` key.
- [ ] Add regression test: `prologueSeen` returns `true` when the stub returns `'1'` for `blinkless:prologue-seen`, and `false` for any other value such as `'0'` or `'true'`.
- [ ] Add regression test: `prologueSeen` returns `false` (does not throw) when `getItem` throws.
## Task 3: Regression test for single-flight playback (REQ-PS02)
In `tests/prologue.test.ts`, set `globalThis.document = { getElementById: () => null }` so `tell` returns at its DOM guard.
- [ ] Add regression test: two synchronous calls to `playPrologue({ muted: true, fromGesture: true })` return the same promise object.
- [ ] Add regression test: after that promise settles, a new call returns a different promise (the `finally` reset `running` to `null`).
- [ ] Add regression test: the call resolves without touching `localStorage` when the DOM nodes are missing (REQ-PS06.6).
## Task 4: Make the prologue data testable without changing behaviour
- [ ] In `src/prologue.ts`, add `export` to `holdMs`, `BEATS` and `ANGEL_STAGES` (no other change). Run `npm run build` to confirm nothing else is affected, and confirm that `src/main.ts` and `index.html` do not rely on them being private.
- [ ] Add regression test: `ANGEL_STAGES.length` is 11 and stage 0 has `opacity` 0.
- [ ] Add regression test: from stage 1 to stage 10, `opacity` and `scale` never decrease.
- [ ] Add regression test: every `BEATS[i].angel` is an integer within `0..ANGEL_STAGES.length - 1`, and the `angel` sequence never decreases.
- [ ] Add regression test: exactly one beat has `final: true`, it is the last beat, and its `lines` is `['Don’t blink.']`.
- [ ] Add regression test: `holdMs` returns 5200 for the final beat, 2800 for a beat with a `logo`, and for a text beat stays within 2800..7000; a beat with 400 characters returns 7000.
- [ ] Add regression test: `holdMs` ignores HTML tags when counting characters (a line `'<em>ab</em>'` counts as 2 characters).
- [ ] Add regression test: no string in `BEATS[*].lines` or `sign` contains `<script`, and tags other than `<em>` are absent (guards the `innerHTML` assignment in `render`).
## Task 5: Regression tests for story constants and the Tenebrae hand-off (REQ-PS10, REQ-PS11)
Create `tests/story.test.ts`. Importing `../src/story.ts` already works headless (`tests/vigil.test.ts` does it).
- [ ] Add regression test: `STOPPED_AT` equals 197 and `chapelMinutes(0)` equals 197.
- [ ] Add regression test: `chapelMinutes(60)` equals `STOPPED_AT + 1`.
- [ ] Add regression test: `LAUDS_AT` equals 75 and `CRANK_SECONDS` equals 4.5.
- [ ] Add regression test: `NOTE_TEXT`, `WAKELIN_LETTER` and `LAST_CYLINDER_LINES` are non-empty arrays of non-empty strings.
- [ ] Add regression test (in `tests/horror.test.ts` style): after `holdOpening()` then `beginTenebrae(STORY_TENEBRAE)`, the director emits `'warning'` on the first update, `'dark'` once the opening clock reaches 7.4 s, and `phase` is `'dark'` afterwards. This pins the value that `Story.update` passes to `score.tenebrae(STORY_TENEBRAE.darkAt)`.
- [ ] Add regression test: `holdOpening()` on a director whose `phase` is not `'quiet'` (checkpoint reset) leaves `openingHeld` `false`.
- [ ] Add regression test: `beginTenebrae()` called when `phase !== 'quiet'` does nothing (the early return).
## Task 6: Make `Story.allowWake` and `openGate` testable (optional, needs a minimal export)
`Story` needs a `World` for its constructor, so a pure test needs the rules extracted.
- [ ] Decide with the owner whether to extract `allowWake`'s beat table and `openGate`'s decision into exported pure functions (for example `allowWakeFor(beat, index)`), keeping `Story` methods as thin wrappers. Do not do this without approval.
- [ ] If approved, add regression tests for REQ-PS10.12 (`openGate`: `dawn` and `choice` return `'first-light'` or, with the bell rung, `'all-eyes'`; every other beat returns `'open-gate'`) and REQ-PS10.13 (`allowWake`: false in every `STILL` beat; in Chapter I only index 0 in `tenebrae`; only index 0 in `sacristy` and `restored`; true otherwise).
## Task 7: Manual verification of the prologue (REQ-PS01 to PS06)
- [ ] Clear site data (or run `localStorage.removeItem('blinkless:prologue-seen')` and reload). Confirm the gate card appears with "BEFORE YOU ENTER" and nothing plays until a click or key.
- [ ] Click once: the eye opens, the first blink sounds, then the ChronoStrider and AtlasRoX logo cards show, each about 2.8 s.
- [ ] Confirm the angel image changes only while the lids are shut and gets closer card by card; confirm the progress bar reaches 100% on the last card.
- [ ] Confirm the music box stops on "Don’t blink." (the warning card), that the lullaby returns winding down on "Now it is yours.", and that everything goes silent for about a second before the final card, then one heavy impact.
- [ ] Press Space and click to shorten a card; confirm `Space` does not press ENTER THE CHAPEL while the story plays (menu is `inert`).
- [ ] Press Escape mid-story: the telling ends within about 2 s, the sound fades in 0.6 s, the title is usable, and `localStorage['blinkless:prologue-seen']` is `'1'`.
- [ ] Reload: the prologue does not play and the title shows at once (no flash of the title before a first telling on a fresh profile).
- [ ] Click THE STORY: it starts with sound at once (no gate card). Click it twice quickly and confirm only one telling plays.
- [ ] In a private window where `localStorage` throws, confirm the prologue plays each load and the page does not error.
## Task 8: Manual verification of the title screen (REQ-PS07, REQ-PS08)
- [ ] Confirm the vigil clock starts at about 03:17:00 and advances once per second.
- [ ] Move the pointer: the title tilts and the candle flicker varies; rare gusts dim it.
- [ ] Hold the pointer in the right half for more than 4.5 s: the title jumps instantly (no animation). Move left and confirm it stops changing. Switch tabs and back: one more jump.
- [ ] Enable "Reduce motion" in the OS and reload: the clock runs; the tilt, shift and eye do not.
- [ ] Wait for loading to finish: 0.7 s later the Enter eye opens for about 2.2 s. Leave the pointer idle: it peeks every 6 to 14 s, but not while hovered or while the tab is hidden.
- [ ] Title sound: silent until the first click or key; then room tone fades in over about 1.2 s with a tick each second and an occasional stone shift. Start THE STORY: the title sound stops and the prologue's own sound plays. After it ends the title sound returns. Press SOUND OFF: both go silent.
## Task 9: Manual verification of menu -> chapel -> chapters (REQ-PS09 to PS11)
- [ ] Throttle the network and confirm ENTER THE CHAPEL stays disabled with loading labels until `init()` finishes; confirm that a failed asset shows "RELOAD TO TRY AGAIN".
- [ ] Press ENTER THE CHAPEL: pointer locks, the chapter mark reads `I COMPLINE`, the candles are lit, the gate slams shut, and Compline sings.
- [ ] Read the note, then confirm the lamp gutters, the music cuts to silence for about 2.4 s, and the candles go out altar to door over about 7.4 s with the rising cluster ending on the impact when the last candle dies.
- [ ] Confirm that no `warning` drone plays during Chapter I, and that the "My flashlight." subtitle appears only if the flashlight is off.
- [ ] Confirm the card `II Tenebrae` appears about 4.2 s after full dark; restore power and confirm the `matins` bed replaces the dark bed and the archive clock starts ticking after about 2.6 s.
- [ ] Die in each of: the sacristy, after power, after the key, after the Book, after the Strepitus with the light, during the vigil. Retry and confirm the matching beat, chapter mark and sound bed return (`dark` for sacristy and chapter 2, `matins` for `return`, `matins` and `hidden`).
- [ ] Press the pause key and `EXIT`/`title()`: the title returns, the title sound resumes, and ENTER THE CHAPEL starts a fresh Chapter I.
## Task 10: Final checks
- [ ] `npm test` passes, including the new `tests/prologue.test.ts` and `tests/story.test.ts`.
- [ ] `npm run build` passes with zero TypeScript errors.
- [ ] `npm run check:release` passes.
