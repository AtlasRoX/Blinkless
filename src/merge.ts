import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Piece = { start: number; count: number };

/**
 * `mergeGeometries`, plus a record of where each input landed, kept in
 * `userData.pieces` as index (or vertex) ranges. The game ignores it; the
 * inspector uses it to pick and isolate one piece of a merged batch.
 */
export function mergeTracked(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  const merged = mergeGeometries(parts);
  if (!merged) return null;
  const pieces: Piece[] = [];
  let start = 0;
  for (const g of parts) {
    const count = merged.index ? g.index!.count : g.attributes.position.count;
    pieces.push({ start, count });
    start += count;
  }
  merged.userData.pieces = pieces;
  return merged;
}
