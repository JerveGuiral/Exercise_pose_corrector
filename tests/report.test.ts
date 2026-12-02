import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SessionRecord } from '../src/core/models';
import { startPlan } from '../src/core/plans';
import type { ScanRecord } from '../src/core/postureScan';
import { buildReport, reportHtml } from '../src/core/report';

const NOW = new Date(2026, 11, 2, 18, 0).getTime();
const day = (n: number) => new Date(2026, 11, 2 - n, 9, 0).toISOString();
let k = 0;
const rec = (n: number, extra: Partial<SessionRecord> = {}): SessionRecord => ({
  id: `r${k++}`,
  date: day(n),
  exerciseId: 'squat',
  exerciseName: 'Squat',
  score: 90,
  amount: 10,
  durationMs: 120000,
  sets: 1,
  topFaults: [],
  repScores: [100, 90, 70],
  tally: { lean: 1 },
  ...extra,
});
const scan = (n: number, score: number): ScanRecord => ({ id: `s${n}`, date: day(n), score, metrics: [], front: null, side: null });

describe('progress report', () => {
  const history = [rec(0), rec(1), rec(2, { exerciseId: 'plank', exerciseName: 'Plank', score: 70, repScores: [], tally: { sag: 3 } }), rec(20)];

  it('counts only sessions in the chosen period', () => {
    const w = buildReport(history, [], null, 'week', NOW);
    assert.equal(w.sessions, 3);
    assert.equal(w.activeDays, 3);
    assert.equal(w.minutes, 6);
    assert.equal(buildReport(history, [], null, 'month', NOW).sessions, 4);
  });

  it('summarises form, clean reps, faults and exercises', () => {
    const w = buildReport(history, [], null, 'week', NOW);
    assert.equal(w.avgForm, 83);
    assert.equal(w.cleanReps, 4);
    assert.deepEqual(w.topFaults[0], { label: 'Hips sagging', count: 3 });
    assert.equal(w.byExercise[0].id, 'squat');
    assert.ok(w.highlights.some((h) => h.startsWith('Best form: Squat')));
  });

  it('reports the posture score change against the scan before the period', () => {
    const r = buildReport(history, [scan(1, 82), scan(15, 70)], null, 'week', NOW);
    assert.deepEqual(r.posture, { latest: 82, change: 12 });
    assert.ok(r.highlights.includes('Posture score up 12 points'));
  });

  it('includes plan progress and renders printable, escaped HTML', () => {
    const r = buildReport(history, [], { ...startPlan('desk'), done: 4 }, 'week', NOW);
    assert.deepEqual(r.plan, { title: 'Desk Reset', done: 4, total: 12 });
    const html = reportHtml(r, 'Kim <script>');
    assert.ok(html.includes('Pip Coach progress report'));
    assert.ok(html.includes('Kim &lt;script&gt;'));
    assert.ok(!html.includes('<script>'));
  });

  it('handles an empty history', () => {
    const r = buildReport([], [], null, 'week', NOW);
    assert.equal(r.sessions, 0);
    assert.equal(r.avgForm, null);
    assert.ok(reportHtml(r, '').includes('No sessions yet'));
  });
});
