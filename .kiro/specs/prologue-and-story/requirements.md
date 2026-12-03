# Prologue and Story — Requirements
## Overview
Before the player enters the chapel, Blinkless shows a title screen with its own atmosphere and tells a short prologue ("the story behind Blinkless") one time. After the player presses ENTER THE CHAPEL, the `Story` class in `src/story.ts` runs a five-chapter night in Saint Orison's chapel. This spec documents the existing behaviour of `src/prologue.ts`, `src/story.ts`, `src/menu-dread.ts`, `src/menu-ambience.ts` and the sequencing code in `src/main.ts` (menu -> prologue -> chapel). Sound for the prologue and the title is specified in `.kiro/specs/adaptive-audio/`.
## Requirements
### REQ-PS01 Prologue plays once automatically
**User story:** As a first-time player, I want the story behind the game told before I play, so that the angels mean something when I meet them.
**Acceptance criteria**
1. WHEN `src/main.ts` loads AND `prologueSeen()` returns `false`, THEN the game SHALL call `tellStory(false, false)` while the chapel assets load.
2. WHEN `prologueSeen()` returns `true`, THEN the game SHALL NOT start the prologue automatically.
3. `prologueSeen()` SHALL return `true` only when `localStorage.getItem('blinkless:prologue-seen')` equals `'1'` (the `SEEN_KEY` constant).
4. IF reading `localStorage` throws, THEN `prologueSeen()` SHALL return `false`.
5. WHEN the telling ends (finished or skipped), THEN `playPrologue` SHALL write `'1'` to `SEEN_KEY`, add the class `prologue-seen` to `document.documentElement`, and SHALL ignore a storage write error (private browsing) so that the story plays again next time.
6. WHEN `index.html` loads AND `SEEN_KEY` is `'1'`, THEN its inline script SHALL add `prologue-seen` to `<html>` before the title is painted, so the title never flashes before the first telling.
### REQ-PS02 Replay from the title
**User story:** As a returning player, I want to hear the story again, so that I can replay it whenever I like.
**Acceptance criteria**
1. WHEN the player clicks `#story-menu` (THE STORY), THEN `main.ts` SHALL call `tellStory(sound.muted, true)`.
2. WHEN `playPrologue` is called while a telling is in progress, THEN it SHALL return the same promise (the module-level `running`) and SHALL NOT start a second telling.
3. WHEN a telling settles, THEN `running` SHALL be reset to `null` so that a later call starts a new telling.
4. WHILE `tellStory` is running, THEN `telling` SHALL be `true` and `updateMenuSound()` SHALL deactivate the title ambience; WHEN the promise settles, THEN `telling` SHALL be set to `false` and `updateMenuSound()` SHALL run again.
### REQ-PS03 Sound gate
**User story:** As a player, I want to be asked for one click before the story begins, so that sound plays despite browser autoplay rules.
**Acceptance criteria**
1. WHEN `fromGesture` is `true`, THEN `tell` SHALL create the `PrologueScore` immediately inside the click handler and SHALL NOT show the gate card.
2. WHEN `fromGesture` is `false`, THEN `tell` SHALL render the gate card (`renderGate`: "BEFORE YOU ENTER", "Headphones on. Lights off.", "CLICK TO OPEN YOUR EYES") and SHALL wait, in a loop of `hold(60_000)`, until `advance()` or `skip()` runs.
3. WHEN the gate is open, THEN a click on `#prologue`, or any key while gated (except Ctrl/Meta/Alt combinations and `KeyV`), or `Space`/`Enter`/`ArrowRight` at any time SHALL call `advance()`, which creates and unlocks the score and ends the wait.
4. WHEN the gate is passed without a skip, THEN the root SHALL receive the class `waking`, and after 160 ms the score SHALL play `blink({ pan: 0, near: 0.35, first: true })`, followed by a 900 ms pause.
5. The first card SHALL NOT appear before `ready`, which is `Promise.race([preload(), pause(1500)])`: the images are decoded, or 1.5 s have passed, whichever is first.
### REQ-PS04 Story told between blinks
**User story:** As a player, I want the angel to approach only while the eyes are shut, so that the prologue teaches the game's rule by itself.
**Acceptance criteria**
1. The prologue SHALL consist of the 13 entries of `BEATS`; the last entry has `final: true`.
2. FOR EACH beat, THEN `tell` SHALL add the class `shut`, wait `CLOSE_MS + SHUT_MS` (130 + 170 ms), and only then call `render(card, beat)` and `setStage(angel, ANGEL_STAGES[beat.angel])`, so the angel image changes only while the lids are closed.
3. `ANGEL_STAGES` SHALL contain 11 stages (indices 0..10); stage 0 SHALL have `opacity` 0, and `opacity` and `scale` SHALL not decrease from stage 1 to stage 10.
4. Each beat's `angel` index SHALL be a valid index into `ANGEL_STAGES`, and the sequence of `angel` values SHALL not decrease from the first beat to the last.
5. WHEN a beat's `angel` differs from the previous stage AND the new stage has `opacity > 0`, THEN the score `blink` SHALL receive `pan = stage.x / 30` and `near = beat.angel / (ANGEL_STAGES.length - 1)`; otherwise it SHALL receive `null`.
6. `holdMs(beat)` SHALL return 5200 for the final beat, 2800 for a beat with a logo, and otherwise `min(7000, max(2800, 1400 + chars * 45 + lines * 450))` where `chars` counts the characters of the lines with tags removed plus the length of `sign`.
7. WHEN a beat has `reveal`, THEN `score.reveal(beat.reveal)` SHALL be called after the card opens (the beat ending "The angel was gone." uses 1.25 s).
8. WHEN a beat has `mood`, THEN `score.set(beat.mood)` SHALL be called after the card is rendered.
9. `render` SHALL write static, trusted markup only (strings from `BEATS`, `EYE`, `beat.logo`); it SHALL NOT insert user input.
### REQ-PS05 Final card
**User story:** As a player, I want a moment of silence before "Don't blink.", so that the last card lands.
**Acceptance criteria**
1. WHEN the final beat is reached, THEN `tell` SHALL call `score.silence()`, close the lids and wait `CLOSE_MS + HUSH_MS` (1150 ms) before rendering.
2. WHEN the final card opens, THEN `score.impact()` SHALL be called and the card SHALL hold for 5200 ms.
3. The final card SHALL include a visually hidden `<p>` with the text `Don’t blink.` for assistive technology.
### REQ-PS06 Skipping and input isolation
**User story:** As a player, I want to skip the story, and I want nothing behind it to react to my keys.
**Acceptance criteria**
1. WHEN the player presses `Escape` or clicks `#prologue-skip`, THEN `skipped` SHALL become `true` and any current `hold` SHALL end at once.
2. WHEN `skipped` is `true`, THEN the beat loop SHALL stop and the score SHALL close with a 0.6 s fade; otherwise it SHALL close with a 2.6 s fade.
3. WHEN a click or key is used to advance a card, THEN the handler SHALL call `preventDefault()` on the key event so `Space` does not press the focused button.
4. WHILE the prologue plays, THEN `#menu` SHALL have `inert = true` and the active element SHALL be blurred; WHEN it ends, THEN `inert` SHALL be set back to `false`.
5. WHEN the telling ends, THEN `keydown`, `click` and skip-button listeners SHALL be removed and `card` SHALL be emptied.
6. IF `#prologue`, `.prologue-card`, `.prologue-angel`, `.prologue-progress i` or `#prologue-skip` is missing from the DOM, THEN `tell` SHALL return without doing anything.
### REQ-PS07 Title screen atmosphere
**User story:** As a player on the title screen, I want it to feel watched, so that the dread starts before the game.
**Acceptance criteria**
1. WHEN `startMenuDread()` runs AND `#menu`, `#vigil-clock`, `h1.title` or `#title-art` is missing, THEN it SHALL return without effect.
2. The vigil clock SHALL start at `03:17:00` (`3 * 3600 + 17 * 60` seconds) and SHALL advance by the real seconds elapsed since the start, wrapping at 24 hours.
3. WHEN `prefers-reduced-motion: reduce` matches, THEN `startMenuDread()` SHALL start the clock only and SHALL NOT start the title tilt, the title shift or the eye.
4. WHILE `#menu` has the class `hidden`, THEN the title animation, the title shift and the eye saccades SHALL do nothing.
5. The title shift (`shiftWhenUnwatched`) SHALL count the player as watching while the pointer is in the left half of the window, and as away when the pointer is in the right half or the document is hidden.
6. WHEN the player has been away for more than `LOOK_AWAY_MS` (4500 ms), checked every 500 ms, THEN the title SHALL jump by one `shift()` step with no transition and `awaySince` SHALL reset.
7. The nth shift SHALL use `dx = min(1 + n * 1.4, 7) * (n odd ? 1 : -0.6)`, `dy = min(0.6 + n * 0.8, 4)` and `rotation = (n odd ? 0.35 : -0.25) * min(n, 3)` degrees.
8. WHEN the document becomes hidden, THEN the title SHALL shift once at once.
9. The Enter button's eye SHALL re-target every 120 to 380 ms, SHALL open (class `peek`) for 2200 ms 700 ms after `#begin` becomes enabled, and SHALL otherwise peek every 6 to 14 s only when the button is enabled, not hovered, the menu is shown and the document is visible.
### REQ-PS08 Title sound
**User story:** As a player on the title screen, I want room sound that begins after my first click, so that the title is not silent but never plays against the story.
**Acceptance criteria**
1. `main.ts` SHALL set the ambience active only while `onTitle && !telling`, where `onTitle` is `mode === 'menu'` as set in `setMode`.
2. WHEN `MenuAmbience.setActive(true)` runs AND `navigator.userActivation?.hasBeenActive` is `true`, THEN the audio context SHALL be created at once; otherwise it SHALL be created on the first `pointerdown` or `keydown` while active.
3. The ambience SHALL be audible only while `active && !muted && !document.hidden`, at master level `LEVEL` (0.6) with a fade-in time constant `FADE_IN` (1.2 s) and a fade-out time constant `FADE_OUT` (0.25 s).
4. WHILE audible, THEN the clip `fx-clock-tick` SHALL play every `TICK_MS` (1000 ms) at volume 0.07, and a stone shift (`stone-shift-a` or `stone-shift-b`) SHALL play at a random interval of `SHIFT_MIN_MS` + up to `SHIFT_RANGE_MS` (14 to 36 s).
5. WHEN the ambience stops being audible, THEN the context SHALL be suspended 1250 ms later (`FADE_OUT * 5000`) unless it became audible again, so the game's `Soundscape` has the output device.
6. WHEN the player toggles sound, THEN `toggleSound` SHALL call both `sound.mute(...)` and `menuSound.mute(sound.muted)`.
### REQ-PS09 Menu to prologue to chapel sequencing
**User story:** As a player, I want to enter the chapel only when it is ready, with the story out of the way.
**Acceptance criteria**
1. WHILE `init()` is loading, THEN `#begin` SHALL be disabled and `#begin-label` SHALL show the loading text (`makeWorld` labels, then `AWAKENING THE ANGELS`).
2. WHEN `init()` succeeds, THEN `ready` SHALL be `true`, `#begin` SHALL be enabled and the label SHALL read `ENTER THE CHAPEL`.
3. IF `init()` throws, THEN the label SHALL read `RELOAD TO TRY AGAIN`, `#begin` SHALL reload the page, and a notice SHALL be shown.
4. WHEN `start(resumeCheckpoint)` is called AND `ready` is `false`, THEN it SHALL return without effect.
5. WHEN `start()` runs, THEN it SHALL call, in order, `clearCheckpoint()` (unless resuming), `reset(...)`, `setMode('playing')`, `sound.start()`, `lock()`, and then either `story.start()` (fresh run), `story.resume(...)` (checkpoint), or show the subtitle `The chapel remembers you.` when no `Story` exists.
6. WHILE `mode` is `'menu'`, THEN the camera SHALL idle on its menu path (`menuCam`) with a field of view of `MENU_FOV` (56); WHEN the mode changes, THEN the field of view SHALL be `PLAY_FOV` (64).
7. WHEN the player exits to the title (`title()`), THEN `setMode('menu')`, pointer-lock release, `sound.pause()` and `reset()` SHALL run, and the title ambience SHALL become active again if no story is being told.
### REQ-PS10 Chapter structure of the night
**User story:** As a player, I want the night to unfold in chapters, so that I know where I am in the story.
**Acceptance criteria**
1. `Story.beat` SHALL be one of the `Beat` values: `arrival`, `approach`, `reading`, `read`, `gutter`, `hush`, `tenebrae`, `sacristy`, `restored`, `return`, `matins`, `hidden`, `strepitus`, `carry`, `lowered`, `relight`, `kneel`, `vigil`, `dawn`, `choice`, `kept`, `broken`.
2. `Story.inChapterOne` SHALL be `true` exactly for the beats in `CHAPTER_ONE` (`arrival` through `tenebrae`).
3. WHEN `Story.start()` runs, THEN the beat SHALL be `arrival`, the chapter mark SHALL be `I COMPLINE`, `HorrorDirector.holdOpening()` SHALL be called, the gate SHALL be open (`GATE_OPEN`), and `score.compline(true)` SHALL begin.
4. WHEN the beat is `gutter` and the lamp life reaches 0, THEN the story SHALL call `compline(false, true)`, `sound.hush(2.4)` and set the beat `hush`.
5. WHEN the beat has been `hush` for more than 1.9 s, THEN the story SHALL set the beat `tenebrae`, call `horror.beginTenebrae(STORY_TENEBRAE)` and call `score.tenebrae(STORY_TENEBRAE.darkAt)` in the same update.
6. WHEN the `HorrorDirector` emits `'dark'` AND `story.inChapterOne`, THEN `main.ts` SHALL call `story.onDark(lightOn)` instead of the default "My flashlight." subtitle, and `onDark` SHALL act only while the beat is `tenebrae`.
7. WHEN the dark clock passes 4.2 s in `tenebrae`, THEN the beat SHALL become `sacristy`, the chapter card `II Tenebrae` SHALL show, and the objective SHALL read `Restore the power in the sacristy.`
8. WHEN power is restored (`onPower`), THEN the beat SHALL become `restored` if it was `sacristy`, and the archive clock SHALL start ticking 2.6 s later unless it already runs.
9. WHEN the beat is `return` and `player.x < -7.35`, THEN the beat SHALL become `matins` with the card `III Matins`.
10. WHEN the beat is `strepitus` for more than 4.2 s, THEN it SHALL become `carry`.
11. WHEN the vigil clock reaches `LAUDS_AT` (75 s), THEN `firstLight()` SHALL run.
12. `Story.openGate()` SHALL return `'all-eyes'` when the beat is `dawn` or `choice` and the bell was rung, `'first-light'` for `dawn` or `choice` otherwise, and `'open-gate'` in every other beat.
13. `Story.allowWake(index)` SHALL return `false` for every beat in `STILL`; in Chapter I only angel 0 in the `tenebrae` beat; in `sacristy` and `restored` only angel 0; and `true` otherwise.
### REQ-PS11 Resuming a checkpoint
**User story:** As a player who was caught, I want to resume at the right chapter.
**Acceptance criteria**
1. WHEN `Story.resume(powered, hasKey, chapter, oil)` is called with `chapter === 3`, THEN the beat SHALL be `kneel` and `beginVigil()` SHALL run.
2. WHEN `chapter === 2`, THEN the beat SHALL be `carry`, `carrying` SHALL be `true`, and `score.dark(true)` SHALL start.
3. WHEN `chapter === 1`, THEN the beat SHALL be `hidden` and `score.matins(true)` SHALL start.
4. WHEN `chapter === 0` AND (`hasKey` OR `powered`), THEN the beat SHALL be `matins` if `hasKey`, otherwise `return`, and `score.matins(true)` SHALL start.
5. WHEN `chapter === 0` AND neither is true, THEN the beat SHALL be `sacristy` and `score.dark(true)` SHALL start.
6. `chapelMinutes(secondsRunning)` SHALL equal `STOPPED_AT + secondsRunning / 60`, with `STOPPED_AT = 3 * 60 + 17` (the chapel clocks stopped at 3:17).
## Acceptance criteria
- A first cold load plays the prologue after one click or key, marks it seen, and ENTER THE CHAPEL enters Chapter I with the candles lit.
- A second load does not play the prologue and shows the title at once; THE STORY plays it again with sound from the click.
- Escape during the prologue ends it within about 1.9 s (`CLOSE_MS + SHUT_MS + 250` ms, then 1300 ms of fade) and the title is usable afterwards.
- `npm test` passes, including any regression tests added by `tasks.md`.
- No test in this spec uses a browser, WebGL or the Web Audio API.
