import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { demoClip } from '../src/core/demos';
import { WorkoutEngine } from '../src/core/engine';
import { EXERCISES, exerciseById } from '../src/core/exercises';
import { KEYPOINT_COUNT, type Pt } from '../src/core/landmarks';
import { DEFAULT_SETTINGS } from '../src/core/models';
import { EXERCISE_CATEGORY } from '../src/theme';

const toPts = (flat: number[]): Pt[] => Array.from({ length: KEYPOINT_COUNT }, (_, i) => ({ x: flat[i * 3], y: flat[i * 3 + 1], v: flat[i * 3 + 2] }));

describe('exercise library', () => {
  it('every exercise has a category, difficulty, muscles and a unique id', () => {
    const ids = new Set<string>();
    for (const e of EXERCISES) {
      assert.ok(!ids.has(e.id), `duplicate ${e.id}`);
      ids.add(e.id);
      assert.ok(EXERCISE_CATEGORY[e.id], `${e.id} has no category`);
      assert.ok(e.level && e.muscles && e.facing, `${e.id} is missing metadata`);
      assert.ok(e.cues.length >= 3, e.id);
    }
    assert.ok(EXERCISES.length >= 22);
  });

  it('the real engine counts reps when fed each rep exercise’s demo', () => {
    for (const e of EXERCISES.filter((x) => x.kind === 'reps')) {
      const eng = new WorkoutEngine(e, { ...DEFAULT_SETTINGS, voice: false, targetReps: 50, sets: 1 });
      eng.start();
      const frames = demoClip(e.id)!.frames;
      // Hold the first pose so the countdown and smoothing settle, then play the loop three times.
      for (let i = 0; i < 160; i++) eng.process(toPts(frames[0].pts), 33);
      for (let loop = 0; loop < 3; loop++) for (const f of frames) eng.process(toPts(f.pts), 66);
      assert.ok(eng.reps >= 2, `${e.id} counted ${eng.reps} reps`);
    }
  });

  it('shrug adapts to the person’s relaxed shoulder height', () => {
    const e = exerciseById('shrug');
    const frames = demoClip('shrug')!.frames;
    const ctx = {};
    const first = e.read(toPts(frames[0].pts), ctx).metric;
    const top = Math.max(...frames.map((f) => e.read(toPts(f.pts), ctx).metric));
    assert.ok(first < 30 && top > 70);
  });
});
