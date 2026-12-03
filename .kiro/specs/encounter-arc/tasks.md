# Encounter Arc — Tasks

## Task 1: Verify blackout timing across frame rates

- [ ] Run `npm test` and confirm all tests in `tests/horror.test.ts` pass.
- [ ] Pay specific attention to the `'blackout timing is consistent across frame rates'` test: it checks 20, 30, 60, and 144 fps and both powered/unpowered states.
- [ ] If any timing test fails, audit `HorrorDirector.update` for accumulated-delta drift and switch to absolute `this.elapsed` comparisons.

## Task 2: Verify candleStrength extinguishing behaviour

- [ ] Run `npm test` and confirm the `'candles extinguish from the altar to the entrance'` test passes.
- [ ] Manually verify in the browser that candles go out altar-to-entrance (negative Z first) during the blackout sequence.
- [ ] Confirm no candle re-lights mid-wave.

## Task 3: Verify angel awakening conditions

- [ ] Run `npm test` and confirm the `'second angel awakens during an outage'` and `'both old progression triggers still wake the second angel'` tests pass.
- [ ] In-game: start a fresh run and confirm Angel 0 stays still for the first 2.5 seconds of candlelight (while not being looked at).
- [ ] Confirm Angel 1 does not appear until after the blackout, power restoration with player past midpoint, or key pickup.

## Task 4: Verify checkpoint behaviour

- [ ] Run `npm test` and confirm `'checkpoint retry stays dark; a new game restores the whole sequence'` passes.
- [ ] In-game: die at the archive and confirm the game restarts dark with heartbeat already active.
- [ ] Confirm a full menu restart returns to candlelit opening with no heartbeat.

## Task 5: Verify pause correctness

- [ ] Press Escape mid-encounter and confirm: angel positions unchanged, blackout timer not advancing, audio muted.
- [ ] Alt-tab away and confirm the game auto-pauses.
- [ ] Resume and confirm all state is exactly as left.

## Task 6: Confirm escape completion sequence

- [ ] Complete a full run: power → key → gate.
- [ ] Confirm the gate opens with audio cue and the completion state is set.
- [ ] Confirm the menu offers a replay option that resets cleanly.

## Task 7: Run full release check

- [ ] `npm run build` — zero TypeScript errors, clean Vite output.
- [ ] `npm run check:release` — no credential patterns, manifest verified, no dev controls in bundle.
- [ ] `npm run preview -- --port 4188` — confirm the production build plays correctly.
