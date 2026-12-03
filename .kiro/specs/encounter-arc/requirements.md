# Encounter Arc — Requirements

## Overview

Blinkless ships a complete 8–12 minute encounter loop across five spaces: entrance vestibule, cloister, nave, sacristy, and archive. The arc covers the player's first contact with the angels through to escape.

## Requirements

### REQ-01 Arrival and tutorial-free teaching

- The player enters a candlelit chapel and sees a stone angel at the far end of the cloister.
- Within the first 7 seconds of active play, the player must have an opportunity to discover the angel's core mechanic without any text prompt: look away, see it closer when you return.
- No tutorial text, popups, or arrows are displayed during this window.
- The candlelight must remain fully lit for these first 7 seconds.

### REQ-02 Blackout sequence

- At 7 seconds of active gameplay, a `'warning'` event fires and the first sign of power failure appears (candle flicker).
- At 8 seconds, candles begin extinguishing from the altar toward the entrance.
- At 10 seconds, full darkness is reached and a `'dark'` event fires.
- Timing is derived from absolute elapsed time, not accumulated deltas, so it is consistent across frame rates (20–144 fps).
- These thresholds live in `OPENING_TIMING` in `src/horror.ts`.

### REQ-03 Power restoration objective

- The sacristy contains an electrical cabinet (`src/power-cabinet.ts`) that the player must interact with to restore power.
- Restoring power before the blackout completes does not prevent the blackout from occurring.
- Restoring power after the blackout turns on service lights throughout the chapel.
- The power interaction requires holding E for a visible duration, giving the player a forced look-away moment.

### REQ-04 Key and gate escape

- The archive contains a gate key the player must collect.
- The entrance vestibule gate remains locked until the key is collected.
- The gate opens with an audible creak. The sequence completes on exit.
- A `'complete'` state is set when the player passes through the gate.

### REQ-05 Checkpoint on death

- When an angel captures the player, a checkpoint restart returns them to the sacristy entrance with the blackout already in effect.
- `HorrorDirector.reset(true)` sets `blackout = 1`, `aware = true`, `fear = 0.25`.
- Full game restart (`reset()`) returns to the candlelit opening.
- Neither checkpoint nor full restart should produce a death animation or long cutscene.

### REQ-06 Pause behaviour

- Pressing Escape pauses gameplay and releases the pointer lock.
- While paused: the render loop stops advancing, angel positions do not change, the blackout timer does not advance, and audio is muted.
- Tab visibility changes (`visibilitychange`) also trigger a pause.
- Resuming restores the exact state at the moment of pause.

### REQ-07 Completion state

- After escape, the menu is shown with a "play again" option.
- No credits roll or external navigation occurs.
- The replay option calls `start()` which resets all state via `HorrorDirector.reset()`.

## Acceptance criteria

- A cold playthrough from first load to escape completes in 8–12 minutes at a measured walking pace.
- The blackout hits within ±1 frame of 7 s (warning) and 10 s (dark) at 20, 30, 60, and 144 fps.
- Dying at the archive checkpoint and retrying is completable without a full restart.
- No test in `tests/horror.test.ts` or `tests/rules.test.ts` fails.
