import test from 'node:test';
import assert from 'node:assert/strict';
import { stepsAlong, pathLength, wayStation } from '../src/wayfinding.ts';

const path = [{ x: 0, z: -2 }, { x: 0, z: -4 }, { x: 2, z: -4 }];
const from = { x: 0, z: 0 };

test('footprints follow the path at one stride, alternating feet', () => {
  const prints = stepsAlong(path, from, .5, 12);
  assert.equal(prints.length, Math.floor((pathLength(path, from) - .25) / .5) + 1);
  for (let i = 1; i < prints.length; i++) {
    assert.equal(prints[i].side, -prints[i - 1].side);
    assert.ok(Math.abs(Math.hypot(prints[i].x - prints[i - 1].x, prints[i].z - prints[i - 1].z) - .5) < .3);
  }
  // Walking toward -z, then turning toward +x.
  assert.ok(Math.abs(prints[0].yaw) < 1e-9);
  assert.ok(Math.abs(prints.at(-1)!.yaw + Math.PI / 2) < 1e-9);
});

test('footprints stop at their reach', () => {
  assert.ok(stepsAlong(path, from, .5, 2).every((p) => Math.hypot(p.x, p.z) <= 2.01));
  assert.deepEqual(stepsAlong([], from), []);
});

test('the way leads to the note in Chapter I and nowhere during the vigil', () => {
  assert.equal(wayStation('approach', false, false), 'note');
  assert.equal(wayStation('sacristy', false, false), 'power');
  for (const beat of ['tenebrae', 'strepitus', 'vigil', 'dawn', 'kept'] as const) assert.equal(wayStation(beat, true, true), null);
});
