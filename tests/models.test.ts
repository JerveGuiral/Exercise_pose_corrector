import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_PROFILE, DEFAULT_SETTINGS, displayName, resolveSettings, withExerciseTargets } from '../src/core/models';

describe('per-exercise targets', () => {
  it('falls back to the global settings when no override exists', () => {
    assert.deepEqual(resolveSettings(DEFAULT_SETTINGS, 'squat'), DEFAULT_SETTINGS);
  });

  it('applies an override only to its own exercise', () => {
    const s = withExerciseTargets(DEFAULT_SETTINGS, 'jack', { targetReps: 30 });
    assert.equal(resolveSettings(s, 'jack').targetReps, 30);
    assert.equal(resolveSettings(s, 'squat').targetReps, DEFAULT_SETTINGS.targetReps);
    assert.equal(resolveSettings(s, 'jack').sets, DEFAULT_SETTINGS.sets);
  });

  it('merges successive overrides and keeps others intact', () => {
    let s = withExerciseTargets(DEFAULT_SETTINGS, 'plank', { holdSeconds: 45 });
    s = withExerciseTargets(s, 'plank', { sets: 2 });
    s = withExerciseTargets(s, 'curl', { targetReps: 12 });
    assert.deepEqual(s.perExercise, { plank: { holdSeconds: 45, sets: 2 }, curl: { targetReps: 12 } });
    assert.equal(DEFAULT_SETTINGS.perExercise, undefined, 'defaults are not mutated');
  });
});

describe('displayName', () => {
  it('uses a friendly fallback for an empty name', () => {
    assert.equal(displayName(DEFAULT_PROFILE), 'there');
    assert.equal(displayName({ ...DEFAULT_PROFILE, name: '  ' }), 'there');
    assert.equal(displayName({ ...DEFAULT_PROFILE, name: 'Jerve' }), 'Jerve');
  });
});
