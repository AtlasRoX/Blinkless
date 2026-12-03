/**
 * Floor heights for the parts of Saint Orison's that are not on the nave floor
 * (STORY.md, section 9): the crypt and Wakelin's chamber under the sanctuary, and
 * the west tower above the gate. No two walkable floors overlap in plan, so the
 * height of the floor is a function of x and z alone.
 */

/**
 * A walkable rectangle with its floor: flat, or a stair rising along z from y0 at z0
 * to y1 at z1. Neighbours overlap by more than a body's width so that walking from
 * one to the next never meets a seam; walls (obstacles) say where the doors are, and
 * where two overlap the earlier region's floor wins.
 */
export type FloorRegion = { name: string; x0: number; x1: number; z0: number; z1: number; y: number | { z0: number; y0: number; z1: number; y1: number } };

/** The crypt stair leaves the sanctuary through the north end of the east wall. */
export const CRYPT_DOOR = { x0: -6.6, x1: -5.2, z: -16 };
/** Floor of the crypt, its anchorhold and the 1887 chamber. */
export const CRYPT_FLOOR = -3.2;
/** The west tower: its stair hall north of the gate, the ringing gallery above the porch. */
export const TOWER_DOOR = { x0: -7.4, x1: -6.2, z: 16 };
export const GALLERY_FLOOR = 5.5;
const LANDING = GALLERY_FLOOR / 2;

export const FLOORS: FloorRegion[] = [
  // The crypt stair: through the wall at nave level, then down to the undercroft.
  { name: 'crypt stair', x0: -6.6, x1: -5.2, z0: -21.9, z1: -14.9, y: { z0: -16.3, y0: 0, z1: -21.3, y1: CRYPT_FLOOR } },
  { name: 'undercroft', x0: -7.4, x1: .6, z0: -26.7, z1: -20.8, y: CRYPT_FLOOR },
  { name: 'anchorhold', x0: -7.4, x1: -5.45, z0: -28.6, z1: -25.6, y: CRYPT_FLOOR },
  { name: 'chamber', x0: -5.15, x1: 2.6, z0: -31.6, z1: -25.6, y: CRYPT_FLOOR },
  // The tower stair: up from the door to a landing, then back to the gallery.
  { name: 'tower stair', x0: -7.4, x1: -6.2, z0: 14.9, z1: 21.4, y: { z0: 16.4, y0: 0, z1: 20.8, y1: LANDING } },
  { name: 'tower flight', x0: -6.0, x1: -4.8, z0: 16.25, z1: 21.4, y: { z0: 20.8, y0: LANDING, z1: 17.4, y1: GALLERY_FLOOR } },
  { name: 'tower landing', x0: -7.4, x1: -4.8, z0: 20.3, z1: 21.95, y: LANDING },
  { name: 'gallery', x0: -5.4, x1: 4.6, z0: 16.25, z1: 21.95, y: GALLERY_FLOOR },
];

const inside = (f: FloorRegion, x: number, z: number, r: number) => x > f.x0 + r && x < f.x1 - r && z > f.z0 + r && z < f.z1 - r;

/** Is (x, z) on one of these floors, at least r from its edges? */
export function onFloors(x: number, z: number, r = 0) { return FLOORS.some((f) => inside(f, x, z, r)); }

/** Height of the floor at (x, z): 0 on the nave level. */
export function floorAt(x: number, z: number) {
  for (const f of FLOORS) {
    if (!inside(f, x, z, 0)) continue;
    if (typeof f.y === 'number') return f.y;
    const t = Math.min(1, Math.max(0, (z - f.y.z0) / (f.y.z1 - f.y.z0)));
    return f.y.y0 + (f.y.y1 - f.y.y0) * t;
  }
  return 0;
}

/** Which part of the chapel a point is in, for the location line of the HUD. */
export function placeName(x: number, z: number) {
  if (z < -15.7) return x < -5.3 && z < -26 ? 'THE ANCHORHOLD' : z < -26 ? 'THE CHAMBER' : 'THE CRYPT';
  if (z > 16) return floorAt(x, z) > 4 ? 'THE TOWER' : 'THE TOWER STAIR';
  if (x > 8) return 'THE SACRISTY';
  if (x < -8) return z < 0 ? 'THE WATCH-HOUSE' : 'THE ARCHIVE';
  return z < -9 ? 'THE SANCTUARY' : 'SAINT ORISON’S CHAPEL';
}
