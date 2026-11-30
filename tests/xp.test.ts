import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SessionRecord } from '../src/core/models';
import { ACCESSORIES, accessoryFor, levelFor, nextAccessory, pipSays, sessionXp, totalXp, xpForNext, xpGain } from '../src/core/xp';

let n = 0;
const rec = (extra: Partial<SessionRecord> = {}): SessionRecord => ({
  id: `r${n++}`,
  date: new Date(2026, 10, 20, 9).toISOString(),
  exerciseId: 'squat',
  exerciseName: 'Squat',
  score: 90,
  amount: 10,
  durationMs: 60000,
  sets: 1,
  topFaults: [],
  repScores: [100, 100, 75],
  tally: {},
  ...extra,
});

describe('XP', () => {
  it('rewards sessions and clean reps', () => {
    assert.equal(sessionXp(rec()), 20 + 2 * 2);
  });

  it('rewards upright minutes for posture checks', () => {
    // 10 minutes tracked at 90% good → 9 upright minutes × 3
    assert.equal(sessionXp(rec({ exerciseId: 'posture', amount: 600, score: 90, repScores: [] })), 20 + 27);
  });

  it('rewards hold time', () => {
    assert.equal(sessionXp(rec({ exerciseId: 'plank', amount: 60, repScores: [] })), 20 + 30);
  });

  it('adds badge bonuses to the total', () => {
    // First session earns the "First step" badge (+50).
    assert.equal(totalXp([rec()]), 24 + 50);
  });
});

describe('levels', () => {
  it('starts at level 1 and climbs with gentle steps', () => {
    assert.deepEqual(levelFor(0), { level: 1, into: 0, need: 100, progress: 0 });
    assert.equal(levelFor(99).level, 1);
    assert.equal(levelFor(100).level, 2);
    assert.equal(levelFor(100 + 150).level, 3);
    assert.equal(xpForNext(3), 200);
  });

  it('reports a level-up when a session crosses the line', () => {
    const before = Array.from({ length: 3 }, () => rec({ repScores: [] }));
    const g = xpGain(before, rec({ repScores: Array(10).fill(100) }));
    assert.ok(g.gained >= 40);
    assert.ok(g.after.level >= g.before.level);
  });
});

describe('Pip outfits', () => {
  it('unlocks outfits by level and always wears the best one', () => {
    assert.equal(accessoryFor(1), 'band');
    assert.equal(accessoryFor(4), 'star');
    assert.equal(accessoryFor(12), 'crown');
    assert.equal(nextAccessory(1)?.id, 'star');
    assert.equal(nextAccessory(99), null);
    assert.deepEqual(ACCESSORIES.map((a) => a.level), [...ACCESSORIES.map((a) => a.level)].sort((a, b) => a - b));
  });
});

describe("Pip's daily line", () => {
  const base = { sessions: 5, streak: 0, todayDone: false, weekDone: 1, weekGoal: 4, name: 'Kerwin', hour: 15 };
  it('greets first-timers and celebrates wins', () => {
    assert.equal(pipSays({ ...base, sessions: 0 }).mood, 'cheer');
    assert.equal(pipSays({ ...base, todayDone: true }).mood, 'proud');
    assert.equal(pipSays({ ...base, todayDone: true, weekDone: 4 }).mood, 'cheer');
  });
  it('protects streaks and knows the time of day', () => {
    assert.match(pipSays({ ...base, streak: 3 }).text, /3-day streak/);
    assert.equal(pipSays({ ...base, hour: 23 }).mood, 'sleepy');
    assert.match(pipSays({ ...base, hour: 8 }).text, /morning/);
  });
});
