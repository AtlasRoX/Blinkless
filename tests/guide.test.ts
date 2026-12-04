import test from 'node:test';
import assert from 'node:assert/strict';
import { guideStation } from '../src/guide.ts';
import type { Beat } from '../src/story.ts';

const ALL: Beat[] = ['arrival', 'approach', 'reading', 'read', 'gutter', 'hush', 'tenebrae', 'sacristy', 'restored', 'return', 'matins', 'hidden', 'strepitus', 'carry', 'lowered', 'relight', 'kneel', 'vigil', 'dawn', 'choice', 'kept', 'broken'];

test('the glow leads through every beat that needs a walk', () => {
  assert.equal(guideStation('sacristy', false, false), 'power');
  assert.equal(guideStation('return', false, false), 'key');
  assert.equal(guideStation('matins', false, false), 'key');
  assert.equal(guideStation('matins', true, false), 'book');
  assert.equal(guideStation('hidden', true, false), 'light');
  assert.equal(guideStation('carry', true, false), 'windlass');
  assert.equal(guideStation('lowered', true, false), 'oil');
  assert.equal(guideStation('lowered', true, true), 'lamp');
  assert.equal(guideStation('kneel', true, true), 'rail');
  assert.equal(guideStation('choice', true, true), 'sign');
});

test('no glow in Chapter I, the Strepitus, the vigil, or toward the gate', () => {
  for (const beat of ['arrival', 'approach', 'reading', 'read', 'gutter', 'hush', 'tenebrae', 'strepitus', 'relight', 'vigil', 'dawn', 'kept', 'broken'] as Beat[]) {
    assert.equal(guideStation(beat, true, true), null, beat);
  }
  for (const beat of ALL) for (const key of [false, true]) for (const oil of [false, true]) assert.notEqual(guideStation(beat, key, oil), 'gate');
});
