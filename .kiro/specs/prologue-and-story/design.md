# Prologue and Story — Design
## Flow from first load to the chapel
```
page load
  index.html inline script ── SEEN_KEY === '1' ──→ <html class="prologue-seen">
  main.ts: startMenuDread(); new MenuAmbience(); init() starts loading the chapel
     │
     ├─ !prologueSeen() ──→ tellStory(false, false) ──→ playPrologue({ muted:false, fromGesture:false })
     │                                                      gate card → click/key → 13 beats → seen
     ▼
  title screen (mode 'menu') ── THE STORY ──→ tellStory(sound.muted, true) ──→ playPrologue({ fromGesture:true })
     │
     │  #begin enabled when init() finishes (ready = true, "ENTER THE CHAPEL")
     ▼
  start() → reset() → setMode('playing') → sound.start() → lock() → story.start()
     ▼
  Chapter I Compline → II Tenebrae → III Matins → IV Strepitus → V Lauds (vigil) → one of the endings
```
## Components
| Component | File | Role |
|---|---|---|
| `playPrologue`, `prologueSeen` | `src/prologue.ts` | Public API. `playPrologue` is single-flight (module variable `running`). |
| `tell` (private) | `src/prologue.ts` | The state machine of one telling: gate, beat loop, close. |
| `BEATS`, `ANGEL_STAGES`, `EYE` | `src/prologue.ts` | Data: 13 cards and 11 angel stages. |
| `PrologueScore` | `src/prologue-score.ts` | The prologue's sound, driven by `Beat.mood`. See `adaptive-audio`. |
| `startMenuDread` | `src/menu-dread.ts` | Vigil clock, title tilt/flicker, title shift, Enter-slab eye. |
| `MenuAmbience` | `src/menu-ambience.ts` | Title room tone, drone, ticks and stone shifts. |
| `Story` | `src/story.ts` | The chapel's chapter state machine, driven by `Story.update(dt)` each frame. |
| `start`, `reset`, `setMode`, `tellStory`, `updateMenuSound` | `src/main.ts` | Sequencing between menu, prologue and play. |
## Prologue state machine (`tell`)
```
guard: required DOM nodes present?  no → return
set up listeners (skip button, keydown, root click); menu.inert = true; blur focus
root: playing + shut; angel = ANGEL_STAGES[0]; progress = 0
ready = race(preload(), pause(1500))
if gated:                       # fromGesture === false
    pause(CLOSE_MS) → gate card, class "gate", eyes open
    while (gated && !skipped) hold(60_000)
    if !skipped: class "waking" → pause(160) → score.blink(first) → pause(900)
    shut → pause(CLOSE_MS + SHUT_MS) → remove gate/waking
await ready
for each beat while !skipped:
    close lids (final beat: score.silence(), pause(CLOSE_MS + HUSH_MS))
    else: score.blink(moved?) ; pause(CLOSE_MS + SHUT_MS)
    render card, set angel stage, apply mood, update progress, open lids
    final beat: score.impact();  beat.reveal: score.reveal(delay)
    hold(holdMs(beat))          # Space or click ends early, Escape ends all
close: shut → score.close(skipped ? 0.6 : 2.6) → leaving → clean up → menu.inert = false
write SEEN_KEY, add class prologue-seen, await score fade
```
### Timing constants (all in `src/prologue.ts`)
| Constant | Value | Meaning |
|---|---|---|
| `CLOSE_MS` | 130 | Lid closing; matches `style.css`. |
| `SHUT_MS` | 170 | Eyes stay shut. |
| `HUSH_MS` | 1150 | Silence before the final card. |
| `ADVANCE_KEYS` | `Space`, `Enter`, `ArrowRight` | Turn the card. |
| `SEEN_KEY` | `'blinkless:prologue-seen'` | Also read by the inline script in `index.html`. |
`holdMs(beat)`: final 5200, logo 2800, otherwise `clamp(1400 + chars * 45 + lines * 450, 2800, 7000)`.
### Angel stages
`ANGEL_STAGES[i]` holds `{ opacity, scale, x, y, blur }` written to the CSS variables `--o`, `--s`, `--x` (vw), `--y` (vh), `--b` (px) by `setStage`. Stage 0 is invisible; stage 10 is `opacity 0.86, scale 1.9, y 12`. Each beat names its stage with `angel`, and the index never decreases, so the angel only gets closer. Stage changes are applied after the lids close, which is the prologue's version of the game rule.
### Sound interface used by the prologue
`PrologueScore` methods called: `unlock()`, `blink({pan, near, first} | null)`, `set(mood)`, `reveal(delay)`, `silence()`, `impact()`, `close(fade)`. `Beat.mood` uses `PrologueMood = { box?: 0|1|2; tick?: boolean; breath?: boolean; bed?: 'dark'|'vigil'|null; heart?: number }`.
### Security note
`render` and `renderGate` assign `innerHTML`. Every string comes from the constants `BEATS` and `EYE` (static, trusted, with `<em>` only). No runtime or user value reaches `innerHTML`. Keep it that way: a new beat must stay a literal in `BEATS`.
## Title screen (`src/menu-dread.ts`)
`startMenuDread()` is called once at module load in `main.ts`.
| Function | Behaviour |
|---|---|
| `startClock` | `#vigil-clock` shows `03:17:00` plus elapsed real seconds (`performance.now()`), ticking each second. Runs even under reduced motion. |
| `animateTitle` | Each `requestAnimationFrame`: eases the pointer (factor 0.035) into a perspective tilt on `h1.title` and writes `--flicker` from layered sines (`0.62 + sin(2.1 s)·0.08 + sin(5.7 s + 1.3)·0.05 + sin(13.1 s)·0.025`), minus a decaying `gust` (set to 1 with probability 0.004 per frame, `×0.94` per frame, weight 0.35). `--flicker` is floored at 0.15. |
| `shiftWhenUnwatched` | Moves `#title-art` by an instant transform after the pointer has stayed in the right half for `LOOK_AWAY_MS` (4500), or once when the tab is hidden. |
| `wakeTheEye` | Pointer-driven candle highlight (`--mx`, `--my`) on `#begin`; saccade timer; label blur-in via `MutationObserver` on `#begin-label`; `peek` class via a second observer on the `disabled` attribute and an idle timer. |
`onMenu()` is `!menu.classList.contains('hidden')`. All four animations check it, so they cost nothing during play.
## Title sound (`src/menu-ambience.ts`)
```
MenuAmbience (one instance in main.ts)
  window pointerdown/keydown (capture) ──→ ensureContext() + apply()   [only while active]
  setActive(v) ← updateMenuSound() = onTitle && !telling
  mute(v)      ← toggleSound()
  apply():  audible = active && !muted && !document.hidden
            master gain → LEVEL (0.6), time constant FADE_IN 1.2 / FADE_OUT 0.25
            audible: resume; setInterval(tick, 1000); schedule stone shift
            not audible: clear timers; suspend ctx after 1250 ms if still silent
```
Graph: three drone oscillators (35.7, 53.6, 71.65 Hz) at gain 0.012, the looped `chapel-ambience` clip at gain 0.55, and one-shots (`fx-clock-tick`, `stone-shift-a/b`) through a 2400 Hz low-pass and a stereo panner. Clips load through `decode` from `src/recordings.ts`; a clip that is missing is skipped, so the drone alone still plays.
## Story state machine (`src/story.ts`)
`Story` is constructed in `init()` as `new Story(world, sound, horror, angels, ui, player)` and receives a `StoryHost` (`tripPower`, `grace`, `beginVigil`, `endVigil`). It talks to the player through `StoryUi` (`card`, `objective`, `subtitle`, `note`, `chapterMark`, `book`, `page`).
| Chapter | Beats | Entry condition | Sound (`sound.score?.`) |
|---|---|---|---|
| I Compline | `arrival`, `approach`, `reading`, `read`, `gutter`, `hush`, `tenebrae` | `Story.start()` | `compline(true)`, `lampGutter`, `compline(false, true)` + `sound.hush(2.4)`, `tenebrae(STORY_TENEBRAE.darkAt)`, `dark(true)` |
| II Tenebrae | `sacristy`, `restored`, `return` | dark clock > 4.2 s | `powerOn`, `matins(true)`, `clockStart`, `clockChime`, `clockTick` |
| III Matins | `matins`, `hidden` | `matins`: `return` and `player.x < -7.35`; `hidden`: the Book is closed (`closeBook`) | `phonograph`, `keys`, `pageTurn`, `reveal` |
| IV Strepitus | `strepitus`, `carry`, `lowered`, `relight` | taking the Sepulchre light (`takeLight`) | `strepitus`, `dark(true)`, `windlass`, `lampLight`, `light` |
| V Lauds (the vigil) | `kneel`, `vigil`, `dawn`, `choice`, `kept`, `broken` | `kneel()` at the rail calls `beginVigil()`, which sets the chapter mark `V LAUDS` | `vigil(true)`, `clockChime`, `lampGutter`, `crowd(true)`, `lauds`, `pen` |
Chapter I's opening is the only place where the story overrides `HorrorDirector` timing: `holdOpening()` freezes the opening clock, and `beginTenebrae(STORY_TENEBRAE)` starts it with `{ warningAt: 0, snuffAt: 1.2, darkAt: 7.4, flashlightGrace: 2.4 }`.
`main.ts` integration points:
- `story.allowWake(i)` gates `shouldAwakenAngel(...)` for each angel.
- `warning` event: `sound.warning()` is skipped while `story.inChapterOne`.
- `dark` event: `story.onDark(lightOn)` while in Chapter I.
- `realization` event: `story.onRealization()` (sets `sawChange`, plays `score.reveal()`).
- Endings: `story.openGate()` picks `endOpenGate`, `endFirstLight` or `endAllEyes`; `story.sign()` leads to `endWatchKept`.
- Checkpoint: `checkpoint.chapter4` is raised to 1 at beat `hidden`, 2 once the light is carried after the Strepitus, and 3 at the vigil; `Story.resume(powered, hasKey, chapter, oil)` restores the matching beat and bed.
### Constants exported from `src/story.ts` that tests can import
`STOPPED_AT` (197), `chapelMinutes(s)`, `LAUDS_AT` (75, already tested against `VIGIL_SECONDS` in `tests/vigil.test.ts`), `CRANK_SECONDS` (4.5), `SEPULCHRE_STAND`, `NOTE_TEXT`, `WAKELIN_LETTER`, `LAST_CYLINDER_LINES`.
## Test strategy
- Pure, headless: `prologueSeen`, `playPrologue` single-flight, `chapelMinutes`, `STOPPED_AT`, `LAUDS_AT`, `STORY_TENEBRAE` sequencing in `HorrorDirector`. Stub `globalThis.localStorage` and `globalThis.document` in the test.
- `holdMs`, `BEATS`, `ANGEL_STAGES` and `Story.allowWake` are not exported or need a `World`. Regression tests for them need a minimal export (no behaviour change) and are listed in `tasks.md` as such.
- Everything that needs a layout engine, pointer, `requestAnimationFrame` or `AudioContext` (the gate, card timing, title tilt, eye, ambience) is covered by manual verification tasks.
