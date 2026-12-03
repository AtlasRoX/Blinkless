# Encounter Arc — Design

## Spaces and their roles

```
Entrance vestibule  ──→  Cloister  ──→  Nave  ──→  Sacristy
        ↑                                              ↓
        └──────────────── Archive ←──────────────────┘
```

Each space serves a distinct encounter role:

| Space | Role |
|---|---|
| Entrance vestibule | Safe introduction. Visible locked gate = clear goal. |
| Cloister | First angel contact. Open sightlines teach the freeze rule. |
| Nave | Longer sightlines broken by pillars. Second angel appears here. |
| Sacristy | Power cabinet forces a look-away decision with the angel nearby. |
| Archive | Key pickup, narrower space, higher tension. |

The route forms a loop so the player re-traverses the cloister. Familiar spaces make statue displacement readable.

## `HorrorDirector` state machine

```
quiet  →(7 s)→  warning  →(8 s)→  snuffing  →(10 s)→  dark
```

State is exposed via `phase`, `blackout` (0..1), `bpm`, and `fear` (0..1). Rendering and audio read these values; they do not write to them.

```typescript
// Canonical timing constants — do not duplicate elsewhere
export const OPENING_TIMING = {
  angelWake: 2.5,    // seconds until first angel activates if seen
  warningAt: 7,      // first flicker / power warning
  snuffAt:   8,      // candles begin extinguishing
  darkAt:    10,     // full blackout
  flashlightGrace: 1.3,
} as const;
```

## Angel awakening

**Angel 0** (cloister): activates when the player has seen it for 2.5 s, or immediately on blackout / power restoration / key pickup.

**Angel 1** (nave/return passage): activates on blackout, or when power is restored and the player has passed the chapel midpoint, or when the key is collected.

This is encoded in `shouldAwakenAngel` in `src/horror.ts`. Nothing else should determine awakening.

## Look-away encounters

The sacristy power interaction is the only mandatory authored look-away. The cabinet's E-hold UI covers the screen center for ~2 s. The first angel is routed into the cloister, giving the player a decision: restore power now and risk the angel advancing, or watch it longer and delay.

No other scripted look-away events exist. All other danger comes from the player's own navigation choices.

## Candle extinguishing

`candleStrength(z, progress)` maps chapel Z position (−14 to +12) and blackout progress (0..1) to a 0..1 flame brightness. Candles extinguish altar-to-entrance, never re-lighting during a wave. This function drives both the candle mesh emissive and the spatial candle lights.

## Fear and heartbeat

`HorrorDirector.fear` (0..1) feeds:
- `bpm` = 58 + fear × 78 (58–136 bpm range)
- `FinishShader.stress` uniform (tightens vignette, increases chromatic aberration)
- Audio mix: breath track switches calm→strained; drone level rises

Fear rises fast on a close observed threat, recovers slowly under restored power and light.

## Checkpoint vs. full restart

| Reset type | `blackout` | `aware` | `fear` | Phase |
|---|---|---|---|---|
| `reset()` | 0 | false | 0 | quiet |
| `reset(true)` | 1 | true | 0.25 | dark |

After checkpoint, the second angel is already awake and the candlelight is gone. The player has the flashlight available.
