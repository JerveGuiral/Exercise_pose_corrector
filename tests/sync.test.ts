import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SessionRecord } from '../src/core/models';
import { fromRow, isValidEmail, normalizeCode, planSync, toRow } from '../src/core/sync';

const rec = (id: string, day: number, extra: Partial<SessionRecord> = {}): SessionRecord => ({
  id,
  date: new Date(2026, 10, day, 9).toISOString(),
  exerciseId: 'squat',
  exerciseName: 'Squat',
  score: 90,
  amount: 3,
  durationMs: 45000.4,
  sets: 1,
  topFaults: [],
  repScores: [100, 75, 90],
  tally: { lean: 1 },
  ...extra,
});

describe('session rows', () => {
  it('round-trips through the database shape and counts clean reps', () => {
    const r = rec('a', 1);
    const row = toRow(r, 'user-1');
    assert.equal(row.user_id, 'user-1');
    assert.equal(row.clean_reps, 2);
    assert.equal(row.duration_ms, 45000);
    assert.deepEqual(fromRow(row), { ...r, durationMs: 45000 });
  });
});

describe('sync merge', () => {
  it('uploads local-only sessions and downloads cloud-only ones', () => {
    const local = [rec('b', 3), rec('a', 1)];
    const remote = [rec('a', 1), rec('c', 2)];
    const p = planSync(local, remote);
    assert.deepEqual(p.upload.map((r) => r.id), ['b']);
    assert.equal(p.downloaded, 1);
    assert.deepEqual(p.merged.map((r) => r.id), ['b', 'c', 'a']);
  });

  it('keeps the local copy when both have the same session', () => {
    const p = planSync([rec('a', 1, { score: 70 })], [rec('a', 1, { score: 99 })]);
    assert.equal(p.merged[0].score, 70);
    assert.equal(p.upload.length, 0);
  });

  it('is a no-op when already in sync', () => {
    const both = [rec('a', 1)];
    const p = planSync(both, both);
    assert.equal(p.upload.length, 0);
    assert.equal(p.downloaded, 0);
  });
});

describe('input checks', () => {
  it('normalizes invite codes', () => {
    assert.equal(normalizeCode(' ab3-xy9 '), 'AB3XY9');
    assert.equal(normalizeCode('abc'), null);
  });

  it('validates emails', () => {
    assert.ok(isValidEmail('me@example.com'));
    assert.ok(!isValidEmail('me@example'));
    assert.ok(!isValidEmail('not an email'));
  });
});
