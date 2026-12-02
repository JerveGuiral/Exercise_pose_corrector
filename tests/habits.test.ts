import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BADGES, badgeStats, computeStreak, longestStreak, newlyEarned, recommendNext, startOfWeek, weekProgress } from '../src/core/habits';
import type { SessionRecord } from '../src/core/models';

// Wednesday 2026-11-18, 15:00 local time.
const NOW = new Date(2026, 10, 18, 15, 0).getTime();
const daysAgo = (n: number, hour = 9) => new Date(2026, 10, 18 - n, hour, 0);

let seq = 0;
function rec(when: Date, exerciseId = 'squat', extra: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: `r${seq++}`,
    date: when.toISOString(),
    exerciseId,
    exerciseName: exerciseId,
    score: 80,
    amount: 10,
    durationMs: 60000,
    sets: 1,
    topFaults: [],
    repScores: [],
    tally: {},
    ...extra,
  };
}
/** History is stored newest first. */
const hist = (...offsets: number[]) => offsets.map((n) => rec(daysAgo(n))).sort((a, b) => b.date.localeCompare(a.date));

describe('streaks', () => {
  it('is zero with no history', () => {
    const s = computeStreak([], NOW);
    assert.equal(s.days, 0);
    assert.equal(s.todayDone, false);
  });

  it('counts consecutive days including today', () => {
    const s = computeStreak(hist(0, 1, 2), NOW);
    assert.equal(s.days, 3);
    assert.equal(s.todayDone, true);
  });

  it('stays alive until today ends when yesterday was active', () => {
    const s = computeStreak(hist(1, 2), NOW);
    assert.equal(s.days, 2);
    assert.equal(s.todayDone, false);
  });

  it('counts several sessions on one day once', () => {
    const h = [rec(daysAgo(0, 8)), rec(daysAgo(0, 18)), rec(daysAgo(1))];
    assert.equal(computeStreak(h, NOW).days, 2);
  });

  it('forgives one missed day per week with a freeze', () => {
    // Active Wed (today), missed Tue, active Mon. Same week → freeze bridges it.
    const s = computeStreak(hist(0, 2), NOW);
    assert.equal(s.days, 2);
    assert.equal(s.frozen.length, 1);
    assert.equal(s.freezeAvailable, false);
  });

  it('does not bridge two missed days in a row', () => {
    const s = computeStreak(hist(0, 3, 4), NOW);
    assert.equal(s.days, 1);
  });

  it('each week has its own freeze', () => {
    // Wed active, Tue missed (this week's freeze), Mon active, Sun missed (last week's freeze), Sat active.
    const s = computeStreak(hist(0, 2, 4), NOW);
    assert.equal(s.days, 3);
    assert.equal(s.frozen.length, 2);
  });

  it('allows only one freeze in the same week', () => {
    // Sunday 2026-11-22: active Sun, Fri, Wed → gaps Sat and Thu are both in the same Mon–Sun week.
    const sunday = new Date(2026, 10, 22, 15).getTime();
    const h = [22, 20, 18].map((d) => rec(new Date(2026, 10, d, 9)));
    const s = computeStreak(h, sunday);
    assert.equal(s.days, 2);
    assert.equal(s.frozen.length, 1);
  });

  it('finds the longest run without freezes', () => {
    assert.equal(longestStreak(hist(0, 1, 5, 6, 7, 8)), 4);
  });
});

describe('weekly goal', () => {
  it('counts distinct active days since Monday', () => {
    const w = weekProgress(hist(0, 1, 1, 2, 3), 4, NOW); // Wed, Tue, Mon this week; Sun last week
    assert.equal(w.done, 3);
    assert.deepEqual(w.days, [true, true, true, false, false, false, false]);
  });

  it('weeks start on Monday', () => {
    assert.equal(new Date(startOfWeek(NOW)).getDay(), 1);
  });
});

describe('badges', () => {
  it('awards the first-session badge and reports it as new', () => {
    const earned = newlyEarned([], rec(daysAgo(0)));
    assert.deepEqual(earned.map((b) => b.id), ['first']);
  });

  it('counts clean reps (85+) across sessions', () => {
    const h = [rec(daysAgo(0), 'squat', { repScores: [90, 85, 70, 100] }), rec(daysAgo(1), 'curl', { repScores: [86] })];
    assert.equal(badgeStats(h).cleanReps, 4);
  });

  it('counts upright minutes from posture sessions', () => {
    const h = [rec(daysAgo(0), 'posture', { amount: 1200, score: 90 })]; // 20 min tracked, 90% good
    assert.equal(badgeStats(h).uprightMinutes, 18);
  });

  it('has unique ids', () => {
    assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
  });
});

describe('next up', () => {
  it('starts posture people with a posture check', () => {
    assert.equal(recommendNext([], 'posture', NOW).exerciseId, 'posture');
    assert.equal(recommendNext([], 'strength', NOW).exerciseId, 'squat');
  });

  it('suggests the matching fix routine when posture slipped today', () => {
    const h = [rec(daysAgo(0), 'posture', { score: 60, tally: { head: 4 } })];
    const n = recommendNext(h, 'posture', NOW);
    assert.equal(n.routine, 'head');
    assert.equal(n.exerciseId, 'chintuck');
    assert.match(n.reason, /slipped/);
  });

  it('suggests a supporting strength move once posture is good (or fixed)', () => {
    const good = recommendNext([rec(daysAgo(0), 'posture', { score: 92 })], 'posture', NOW);
    assert.equal(good.routine, undefined);
    assert.ok(['plank', 'press', 'pushup'].includes(good.exerciseId));
    const fixed = recommendNext([rec(daysAgo(0), 'chintuck'), rec(daysAgo(0), 'posture', { score: 60 })], 'posture', NOW);
    assert.equal(fixed.routine, undefined);
  });

  it('rotates strength people to the least recently done move', () => {
    const h = ['squat', 'pushup', 'bridge', 'lunge', 'plank', 'sumosquat', 'press', 'kneepushup', 'curl', 'sideplank', 'dip'].map((id, i) => rec(daysAgo(i + 1), id));
    assert.equal(recommendNext(h, 'strength', NOW).exerciseId, 'jack');
  });

  it('skips moves that load a joint the person wants to protect', () => {
    const r = recommendNext([rec(daysAgo(1), 'press')], 'strength', NOW, ['knees', 'wrists']);
    assert.ok(!['squat', 'pushup', 'lunge', 'jack', 'plank', 'sumosquat', 'kneepushup', 'dip'].includes(r.exerciseId), r.exerciseId);
  });
});
