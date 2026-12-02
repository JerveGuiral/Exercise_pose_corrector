import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { EXERCISES, exerciseById } from '../src/core/exercises';
import { EXERCISE_GROUPS, TIPS, nextFocus, tipOfDay, weekBalance } from '../src/core/insights';
import type { SessionRecord } from '../src/core/models';

const rec = (exerciseId: string, date: Date): SessionRecord => ({
  id: String(Math.random()), date: date.toISOString(), exerciseId, exerciseName: exerciseId, score: 90, amount: 10, durationMs: 60000, sets: 1, topFaults: [], repScores: [], tally: {},
});

describe('Today insights', () => {
  it('every tip links to a real exercise and every exercise has body areas', () => {
    for (const t of TIPS) assert.equal(exerciseById(t.exerciseId).id, t.exerciseId, t.id);
    for (const e of EXERCISES) assert.ok(EXERCISE_GROUPS[e.id]?.length, e.id);
    assert.equal(new Set(TIPS.map((t) => t.id)).size, TIPS.length);
  });

  it('shows one tip per day and a different one tomorrow', () => {
    const a = tipOfDay(new Date(2026, 11, 2, 8));
    assert.equal(tipOfDay(new Date(2026, 11, 2, 22)).id, a.id);
    assert.notEqual(tipOfDay(new Date(2026, 11, 3, 8)).id, a.id);
  });

  it('counts this week’s training per body area (from Monday)', () => {
    const now = new Date(2026, 11, 2, 12); // Wednesday
    const b = weekBalance([rec('squat', new Date(2026, 11, 1)), rec('bridge', new Date(2026, 11, 2)), rec('plank', new Date(2026, 10, 28))], now);
    assert.equal(b.legs, 2);
    assert.equal(b.core, 1);
    assert.equal(b.upper, 0);
  });

  it('suggests the least trained area with a move that suits the person', () => {
    const bal = { legs: 3, core: 2, upper: 0, back: 1, neck: 1, heart: 1 };
    const f = nextFocus(bal, { groups: ['legs', 'upper', 'core'], avoid: ['wrists'], level: 1 });
    assert.equal(f.group, 'upper');
    assert.ok(!(exerciseById(f.exerciseId).stress ?? []).includes('wrists'), f.exerciseId);
    assert.ok((exerciseById(f.exerciseId).level ?? 1) <= 1);
  });
});
