# Second Angel Escalation — Requirements

## Overview

The second angel turns a manageable single-angel encounter into a two-sightline problem. Its introduction, routing, and awakening conditions must feel earned — not random — and must be achievable by a player who has understood the first angel.

## Requirements

### REQ-SA01 Awakening conditions

The second angel (index 1) awakens under any of these conditions:

1. The blackout completes (`blackoutStarted: true` in `EncounterProgress`).
2. Power is restored **and** the player has passed the chapel midpoint (playerZ > 0).
3. The gate key has been collected (`hasKey: true`).

The second angel must **not** activate before any of these conditions are met, regardless of elapsed time or proximity.

### REQ-SA02 Initial position

The second angel starts in the narrow return passage between the sacristy and the vestibule. The player must pass through or near this passage to complete the escape. This guarantees the player encounters both angels before finishing.

### REQ-SA03 Routing — no wall clipping

The second angel navigates via `pathfind()` from `src/navigation.ts`. Its path must not cross any surface in `obstacles`. Swept separation checks (`hasSpace` in `src/angels.ts`) prevent it from overlapping Angel 0.

### REQ-SA04 Angel-to-angel collision

- Two angels must never occupy overlapping space.
- An observed (frozen) angel is never moved by a collision resolution step.
- A step that would cause overlap is blocked entirely before execution — not corrected afterward.

### REQ-SA05 Pose escalation

Both angels independently progress through poses: Weeping → Watching → Reaching → Lunging. Pose changes only occur while the angel is unobserved. Each angel's pose is independent of the other's.

### REQ-SA06 Spatial audio separation

Both angels have independent scrape audio from `src/audio.ts`. The HRTF panner positions each angel's sound in 3D. The player can distinguish approaching stone from the left vs. right by sound alone.

### REQ-SA07 Two-sightline dilemma

The layout must create moments where covering Angel 0 means turning away from Angel 1 and vice versa. This is not scripted — it emerges from routing Angel 1 through a different corridor than Angel 0.

### REQ-SA08 Speed and reach

Both angels share the same speed parameter passed from `main.ts`. The capture reach is `captureReach` on the `Angel` class (1.1 m). Speed increases proportionally with fear but is capped to prevent unavoidable captures.

## Acceptance criteria

- All tests in `tests/angel-collision.test.ts` pass.
- `shouldAwakenAngel(1, ...)` only returns `true` under the three conditions in REQ-SA01.
- Two angels converging on the player never visually overlap.
- An observed angel is never displaced by the other angel's movement.
- In-game: the second angel does not appear during the candlelit opening (first 10 seconds).
