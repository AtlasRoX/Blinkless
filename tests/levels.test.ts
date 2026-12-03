import test from 'node:test';
import assert from 'node:assert/strict';
import { floorAt, onFloors, FLOORS, CRYPT_FLOOR, GALLERY_FLOOR } from '../src/levels';

test('the crypt stair and tower stair carry the floor between levels without a seam', () => {
  // Crypt: level at the door, the undercroft at the foot, smooth in between.
  assert.equal(floorAt(-5.55, -15.8), 0);
  assert.equal(floorAt(-5.55, -24), CRYPT_FLOOR);
  let last = 0;
  for (let z = -15.8; z > -21.6; z -= .05) { const y = floorAt(-5.55, z); assert(y <= last + 1e-9 && last - y < .05, `crypt stair step at ${z.toFixed(2)}`); last = y; }
  // Tower: up the first flight, across the landing, up the second to the gallery.
  assert.equal(floorAt(-6.8, 15.8), 0);
  assert.equal(floorAt(-6.8, 21.5), GALLERY_FLOOR / 2);
  assert.equal(floorAt(-5.4, 16.8), GALLERY_FLOOR);
  assert.equal(floorAt(0, 19), GALLERY_FLOOR);
  last = 0;
  for (let z = 15.8; z < 21.3; z += .05) { const y = floorAt(-6.8, z); assert(y >= last - 1e-9 && y - last < .05, `tower stair step at ${z.toFixed(2)}`); last = y; }
  for (let z = 21.3; z > 16.6; z -= .05) { const y = floorAt(-5.4, z); assert(y >= last - 1e-9 && y - last < .06, `tower flight step at ${z.toFixed(2)}`); last = y; }
});

test('a body can pass every doorway between floors', () => {
  const r = .23;
  // Nave to crypt stair, stair to undercroft, undercroft to anchorhold and chamber.
  for (const [x, z] of [[-5.55, -15.5], [-5.55, -16.3], [-5.55, -21.0], [-6.4, -26.2], [-.7, -26.2]]) assert(onFloors(x, z, r) || Math.abs(x) < 7.65 - r && Math.abs(z) < 15.6 - r, `blocked at ${x}, ${z}`);
  // Nave to tower stair, flights to landing, top of the flight to the gallery.
  for (const [x, z] of [[-6.8, 15.5], [-6.8, 20.6], [-5.4, 20.6], [-5.0, 16.8]]) assert(onFloors(x, z, r) || Math.abs(x) < 7.65 - r && Math.abs(z) < 15.6 - r, `blocked at ${x}, ${z}`);
  assert(FLOORS.length >= 8);
});
