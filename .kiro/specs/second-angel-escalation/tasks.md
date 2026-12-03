# Second Angel Escalation — Tasks

## Task 1: Run angel collision tests

```sh
node --import tsx --test tests/angel-collision.test.ts
```

- [ ] All 6 tests pass.
- [ ] `'two pursuing angels never overlap while converging'` — verify no visual overlap in-game.
- [ ] `'an observed (frozen) statue is never displaced by an approaching angel'` — critical invariant.

## Task 2: Verify awakening conditions

```sh
node --import tsx --test tests/horror.test.ts
```

- [ ] `'the second angel awakens during an outage even before visiting the archive'` passes.
- [ ] `'both old progression triggers still wake the second angel'` passes.
- [ ] `'the real blackout progression wakes the second angel after electricity trips'` passes.
- [ ] In-game: start a fresh run and confirm Angel 1 is stationary for the full candlelit opening.

## Task 3: Verify collision blocking is pre-step

Review `hasSpace` in `src/angels.ts`:

- [ ] Steps are blocked before execution, not corrected afterward.
- [ ] An angel with `observed === true` is treated as immovable in `hasSpace`.

## Task 4: Verify pose escalation

- [ ] In-game: confirm angels only change pose when the player is not watching them.
- [ ] Confirm pose changes are instant (no interpolation or tweening).
- [ ] Confirm Reaching/Lunging poses only appear when the angel is within close range.

## Task 5: Verify spatial audio separation

- [ ] With headphones, confirm Angel 0's scrape comes from the cloister direction.
- [ ] Confirm Angel 1's scrape comes from the return passage direction.
- [ ] Confirm both scrapes can be heard simultaneously without clipping or phasing.

## Task 6: Verify two-sightline conflict

- [ ] In a full playthrough, confirm there is at least one moment where watching Angel 0 means turning away from Angel 1.
- [ ] Confirm the sacristy/archive corridor is reachable by both angels from different sides.

## Task 7: Verify a frozen angel blocks the other

- [ ] In-game: position Angel 0 (frozen, observed) in a doorway.
- [ ] Confirm Angel 1 routes around it rather than passing through.
- [ ] Run `'pathfinding routes around an inactive statue without pushing it'` from `tests/angel-collision.test.ts`.

## Task 8: Run full test suite

```sh
npm test
```

All tests across all 6 test files must pass.
