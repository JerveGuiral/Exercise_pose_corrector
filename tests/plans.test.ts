import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WorkoutEngine } from '../src/core/engine';
import { EXERCISES, chinTuck, exerciseById, yRaise } from '../src/core/exercises';
import { KEYPOINT_COUNT, type Pt } from '../src/core/landmarks';
import { DEFAULT_SETTINGS } from '../src/core/models';
import { PLAN_TEMPLATES, applyScore, completeSession, nextSession, recommendedTemplate, startPlan, targetFor, totalSessions } from '../src/core/plans';
import { ROUTINES, estimateMinutes, fixRoutineFor, stepSettings } from '../src/core/routines';

describe('posture fix routines', () => {
  it('picks the routine for the most frequent fault', () => {
    assert.equal(fixRoutineFor({ tally: { head: 5, slouch: 2 } }).id, 'head');
    assert.equal(fixRoutineFor({ tally: { slouch: 3, tilt: 1 } }).id, 'slouch');
    assert.equal(fixRoutineFor({ tally: { headtilt: 2 } }).id, 'tilt');
    assert.equal(fixRoutineFor({ tally: {} }).id, 'general');
  });

  it('only uses exercises that exist', () => {
    for (const r of Object.values(ROUTINES)) for (const s of r.steps) assert.equal(exerciseById(s.exerciseId).id, s.exerciseId);
    for (const t of PLAN_TEMPLATES) for (const s of t.sessions) for (const st of s.steps) assert.equal(exerciseById(st.exerciseId).id, st.exerciseId);
  });

  it('keeps corrective routines short (about 3 minutes or less)', () => {
    for (const id of ['head', 'slouch', 'tilt', 'break']) assert.ok(estimateMinutes(ROUTINES[id].steps) <= 3, id);
  });

  it('applies step targets with one set and short rest', () => {
    const s = stepSettings({ ...DEFAULT_SETTINGS, restSeconds: 60 }, { exerciseId: 'yraise', targetReps: 8 });
    assert.equal(s.targetReps, 8);
    assert.equal(s.sets, 1);
    assert.equal(s.restSeconds, 20);
  });
});

describe('adaptive plans', () => {
  it('matches a plan to the goal', () => {
    assert.equal(recommendedTemplate('posture').id, 'desk');
    assert.equal(recommendedTemplate('strength').id, 'strength');
    assert.equal(recommendedTemplate('active').id, 'balanced');
  });

  it('walks through 12 sessions over 4 weeks, then finishes', () => {
    let s = startPlan('desk');
    const t = recommendedTemplate('posture');
    assert.equal(totalSessions(t), 12);
    for (let i = 0; i < 12; i++) {
      const n = nextSession(s);
      assert.ok(n);
      assert.equal(n.week, Math.floor(i / 3) + 1);
      s = completeSession(s);
    }
    assert.equal(nextSession(s), null);
  });

  it('levels up only after two clean sessions in a row', () => {
    let s = startPlan('strength');
    let r = applyScore(s, 'squat', 90);
    assert.equal(r.change, null);
    r = applyScore(r.state, 'squat', 80); // not clean → streak broken
    r = applyScore(r.state, 'squat', 88);
    assert.equal(r.change, null);
    r = applyScore(r.state, 'squat', 95);
    assert.equal(r.change, 'up');
    s = r.state;
    assert.equal(s.levels.squat, 1);
    assert.equal(nextSession(s)!.steps.find((x) => x.exerciseId === 'squat')!.targetReps, 12);
  });

  it('eases off after poor form, never below level 0', () => {
    let r = applyScore(startPlan('strength'), 'pushup', 50);
    assert.equal(r.change, null);
    assert.equal(r.state.levels.pushup, 0);
    r = applyScore({ ...r.state, levels: { pushup: 2 } }, 'pushup', 60);
    assert.equal(r.change, 'down');
    assert.equal(r.state.levels.pushup, 1);
  });

  it('grows holds in 5-second steps and reps in 2s', () => {
    assert.equal(targetFor('plank', 20, 2), 30);
    assert.equal(targetFor('squat', 10, 2), 14);
  });
});

// ---------------------------------------------------------------- new exercises

const blank = (): Pt[] => Array.from({ length: KEYPOINT_COUNT }, () => ({ x: 0, y: 0, v: 0.05 }));

/** Side view of the head: ear `forward` px in front of the shoulder. */
function sideHead(forward: number): Pt[] {
  const p = blank();
  p[5] = { x: 300, y: 300, v: 0.9 };
  p[6] = { x: 305, y: 302, v: 0.5 }; // far shoulder overlaps
  p[3] = { x: 300 + forward, y: 200, v: 0.9 };
  p[0] = { x: 330 + forward, y: 205, v: 0.9 };
  return p;
}

/** Facing the camera; wrists `lift` shoulder-widths above the shoulders. */
function facing(lift: number, uneven = 0): Pt[] {
  const p = blank();
  p[0] = { x: 240, y: 150, v: 0.9 };
  p[5] = { x: 190, y: 250, v: 0.9 };
  p[6] = { x: 290, y: 250, v: 0.9 };
  p[9] = { x: 150, y: 250 - lift * 100, v: 0.9 };
  p[10] = { x: 330, y: 250 - lift * 100 + uneven, v: 0.9 };
  return p;
}

describe('chin tuck and Y raise', () => {
  it('are in the exercise list', () => {
    assert.ok(EXERCISES.includes(chinTuck));
    assert.ok(EXERCISES.includes(yRaise));
  });

  it('chin tuck holds only while the ear is over the shoulder', () => {
    const e = new WorkoutEngine(chinTuck, { ...DEFAULT_SETTINGS, voice: false, holdSeconds: 60 });
    e.start();
    for (let i = 0; i < 30; i++) e.process(sideHead(0), 100);
    const good = e.holdMs;
    assert.ok(good > 2000);
    for (let i = 0; i < 30; i++) e.process(sideHead(60), 100); // head forward
    assert.ok(e.holdMs - good < 600, 'timer stops when the head drifts forward');
    assert.ok((e.tally.head ?? 0) >= 1);
  });

  it('chin tuck asks for a side view when facing the camera', () => {
    assert.match(chinTuck.read(facing(0), {}).need ?? '', /side/i);
  });

  it('counts a Y raise and flags uneven arms', () => {
    const e = new WorkoutEngine(yRaise, { ...DEFAULT_SETTINGS, voice: false });
    e.start();
    const rep = (pose: Pt[]) => {
      for (let i = 0; i < 12; i++) e.process(facing(0), 33);
      for (let i = 0; i < 12; i++) e.process(pose, 33);
      for (let i = 0; i < 12; i++) e.process(facing(0), 33);
    };
    rep(facing(1.5));
    assert.equal(e.reps, 1);
    assert.deepEqual(e.scores, [100]);
    rep(facing(1.5, 60));
    assert.equal(e.reps, 2);
    assert.equal(e.tally.uneven, 1);
  });
});
