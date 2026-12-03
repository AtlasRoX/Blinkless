# Second Angel Escalation — Design

## Awakening gate

`shouldAwakenAngel(index, seen, progress)` in `src/horror.ts` is the single source of truth.

```typescript
// Angel 1 awakening
return index === 1 && (
  progress.blackoutStarted ||
  progress.hasKey ||
  (progress.powered && progress.playerZ > 0)
);
```

`main.ts` calls this each frame and sets `angel.active = true` on the first frame it returns `true`. The activation is one-way: once active, an angel cannot be deactivated.

## Collision design

`hasSpace(proposed, others, obstacles)` in `src/angels.ts` runs a swept check before any step:

```
for each other angel:
  if distance(proposed, other.group.position) < collisionRadius × 2:
    block the step

for each obstacle box:
  if proposed position intersects box expanded by collisionRadius:
    block the step
```

A step is blocked **before execution**. Post-move correction (push-out) is not used because it can displace an observed angel.

## Navigation independence

Each angel has its own `path: Point[]` and `pathTimer: number`. Paths are recomputed via `pathfind()` when the timer expires or the path is exhausted.

The `clear` predicate passed to `pathfind` excludes cells that would be observed by the player (checked via `isObserved`). This prevents the pathfinder from routing an angel through the player's field of view.

## Pose state machine

```
Weeping (0) → Watching (1) → Reaching (2) → Lunging (3)
```

Poses advance only while `angel.observed === false`. Each pose uses a morph target on the shared mesh. `setPose(n)` sets morphTargetInfluences to swap poses instantly — no transition animation.

The game swaps to Reaching or Lunging only when the angel is within a threshold distance of the player. This creates a visual escalation that communicates danger before capture.

## Audio positioning

`src/audio.ts` exposes `scrape(angel)` and `stopScrape(angel)` which update the HRTF panner position based on the angel's group.position. The soundscape differentiates both angels:

- Angel 0 (cloister): primarily approaches from ahead/left.
- Angel 1 (return passage): approaches from behind/right.

The player can hear both simultaneously and distinguish direction.

## Two-sightline conflict — layout

```
[Nave] ─── Pillar ─── [Nave]
   │                      │
 Angel 0                Angel 1
   │                      │
[Sacristy] ────────── [Archive]
```

Angel 0 routes via the cloister and nave. Angel 1 routes via the return passage. The overlap zone is the sacristy/archive corridor, forcing the player to manage both sightlines simultaneously during the key pickup.

## Separation between observed and unobserved angels

If Angel 0 is observed (frozen) and Angel 1 approaches, Angel 1's `hasSpace` check sees Angel 0 as an immovable obstacle. Angel 1 must route around it via pathfinding. This creates dynamic cover: a frozen Angel 0 can physically block Angel 1's approach.
