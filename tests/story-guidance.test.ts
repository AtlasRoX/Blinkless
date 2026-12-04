import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Story, HINTS, HINT_AT, type Beat } from '../src/story.ts';

// Story only schedules with window.setTimeout; run without timers.
(globalThis as { window?: unknown }).window = { setTimeout: () => 0 };

// Recursive no-op stand-in for World, Soundscape, HorrorDirector and the angels.
const stub: any = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : stub),
  apply: () => stub,
  set: () => true,
});

function makeStory() {
  const objectives: string[] = [];
  const subtitles: string[] = [];
  const ui: any = new Proxy({}, {
    get: (_t, k) => (...args: unknown[]) => {
      if (k === 'objective') objectives.push(String(args[0]));
      if (k === 'subtitle') subtitles.push(String(args[0]));
    },
  });
  const story = new Story(stub, stub, stub, [stub, stub], ui, new THREE.Vector3(0, 1.68, 14));
  story.host = { tripPower() {}, grace() {}, beginVigil() {}, endVigil() {} };
  return { story, objectives, subtitles, last: () => objectives.at(-1) ?? '' };
}

const RESUMES: [powered: boolean, hasKey: boolean, chapter: number, oil: boolean][] = [
  [false, false, 0, false], [true, false, 0, false], [true, true, 0, false],
  [true, true, 1, false], [true, true, 2, false], [true, true, 2, true], [true, true, 3, true],
];

test('every checkpoint resumes with an objective, and none points at the gate', () => {
  for (const args of RESUMES) {
    const { story, last } = makeStory();
    story.resume(...args);
    assert.notEqual(last(), '', `no objective after resume(${args})`);
    assert.doesNotMatch(last(), /gate/i, `resume(${args}) points at the gate: ${last()}`);
  }
});

test('restoring the power points to the archive', () => {
  const { story, last } = makeStory();
  story.beat = 'sacristy';
  story.onPower();
  assert.equal(story.beat, 'restored');
  assert.match(last(), /archive/i);
});

test('standing during the vigil still leaves an objective', () => {
  const { story, last } = makeStory();
  story.beat = 'vigil';
  story.breakWatch();
  assert.notEqual(last(), '');
});

test('a stalled player gets two thoughts, then the objective again', () => {
  const { story, objectives, subtitles } = makeStory();
  story.resume(true, false, 0, false);
  const beat: Beat = story.beat;
  const hints = HINTS[beat]!;
  const shown = objectives.length;
  story.update(HINT_AT[0] + 1);
  assert.ok(subtitles.includes(hints[0]));
  story.update(HINT_AT[1] - HINT_AT[0]);
  assert.ok(subtitles.includes(hints[1]));
  story.update(HINT_AT[2] - HINT_AT[1]);
  assert.equal(objectives.length, shown + 1);
  assert.equal(objectives.at(-1), story.objectiveText);
});

test('hints never reveal the statues', () => {
  for (const pair of Object.values(HINTS)) for (const line of pair!) assert.doesNotMatch(line, /angel|statue|veiled|cherub|behind you/i);
});
