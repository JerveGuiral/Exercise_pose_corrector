import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WorkoutEngine } from '../src/core/engine';
import { EXERCISES, exerciseById, squat } from '../src/core/exercises';
import { KEYPOINT_COUNT, type Pt } from '../src/core/landmarks';
import { DEFAULT_SETTINGS } from '../src/core/models';
import { MIN_QUALITY, SetupDebouncer, detectFacing, lowQualityHint, setupCheck, trackingQuality } from '../src/core/setup';

const W = 480;
const H = 640;

/** Whole body standing; `side` narrows the shoulders/hips as if turned side-on. */
function person(opts: { side?: boolean; vis?: number; legVis?: number } = {}): Pt[] {
  const { side = false, vis = 0.9, legVis = vis } = opts;
  const half = side ? 6 : 50;
  const P = (x: number, y: number, v = vis): Pt => ({ x: 240 + x, y, v });
  return [
    P(0, 80), P(-8, 72), P(8, 72), P(-18, 80), P(18, 80),
    P(-half, 150), P(half, 150),
    P(-half - 10, 230), P(half + 10, 230),
    P(-half - 12, 300), P(half + 12, 300),
    P(-half * 0.7, 320), P(half * 0.7, 320),
    P(-half * 0.7, 440, legVis), P(half * 0.7, 440, legVis),
    P(-half * 0.7, 560, legVis), P(half * 0.7, 560, legVis),
  ];
}

describe('facing detection', () => {
  it('tells facing the camera from side-on', () => {
    assert.equal(detectFacing(person()), 'front');
    assert.equal(detectFacing(person({ side: true })), 'side');
  });

  it('is unknown without shoulders', () => {
    const p = person();
    p[5] = { ...p[5], v: 0.05 };
    assert.equal(detectFacing(p), 'unknown');
  });
});

describe('setup check', () => {
  it('lets squats and push-ups be done facing the phone', () => {
    assert.equal(setupCheck(person(), W, H, exerciseById('squat')).ok, true);
    assert.equal(setupCheck(person({ side: true }), W, H, exerciseById('squat')).ok, true);
    for (const id of ['squat', 'pushup', 'kneepushup', 'dip', 'wallsit', 'lunge']) assert.equal(exerciseById(id).facing, 'any', id);
  });

  it('asks for a half turn (not full side-on) for floor moves that need a side view', () => {
    const r = setupCheck(person(), W, H, exerciseById('plank'));
    assert.equal(r.ok, false);
    assert.match(r.hint, /halfway/);
    assert.equal(setupCheck(person({ side: true }), W, H, exerciseById('plank')).ok, true);
  });

  it('only needs the joints the exercise tracks: a squat works with the head cut off', () => {
    const p = person();
    for (const i of [0, 1, 2, 3, 4]) p[i] = { ...p[i], v: 0.05 };
    assert.equal(setupCheck(p, W, H, exerciseById('squat')).ok, true);
  });

  it('accepts someone small in the frame (the tracker zooms in)', () => {
    const p = person().map((q) => ({ ...q, x: 240 + (q.x - 240) * 0.45, y: 100 + q.y * 0.45 }));
    assert.equal(setupCheck(p, W, H, exerciseById('squat')).ok, true);
  });

  it('asks to face the camera for front-view exercises', () => {
    const r = setupCheck(person({ side: true }), W, H, exerciseById('jack'));
    assert.equal(r.ok, false);
    assert.match(r.hint, /face the camera/i);
    assert.equal(setupCheck(person(), W, H, exerciseById('jack')).ok, true);
  });

  it('checks framing before facing', () => {
    const p = person({ side: true });
    p[15] = { ...p[15], v: 0.05 };
    p[16] = { ...p[16], v: 0.05 };
    assert.match(setupCheck(p, W, H, exerciseById('squat')).hint, /feet/);
  });

  it('every exercise declares a facing and key joints', () => {
    for (const e of EXERCISES) {
      assert.ok(e.facing, e.id);
      assert.ok(e.keyJoints, e.id);
    }
  });
});

describe('setup hint debouncing', () => {
  const S = (hint: string, ok = false) => ({ ok, hint, seen: 'front' as const });

  it('keeps a hint until a new one holds for a moment', () => {
    const d = new SetupDebouncer(800);
    assert.equal(d.update(S('Step back'), 33).hint, 'Step back');
    assert.equal(d.update(S('Come closer'), 300).hint, 'Step back');
    assert.equal(d.update(S('Step back'), 33).hint, 'Step back', 'a flicker back resets it');
    assert.equal(d.update(S('Come closer'), 500).hint, 'Step back');
    assert.equal(d.update(S('Come closer'), 400).hint, 'Come closer');
  });

  it('shows good news faster', () => {
    const d = new SetupDebouncer(800);
    d.update(S('Step back'), 33);
    assert.equal(d.update(S("Perfect, you're in frame", true), 450).ok, true);
  });
});

describe('tracking quality', () => {
  it('is high when the key joints are clear and low when they are not', () => {
    assert.ok(trackingQuality(person(), squat.keyJoints) > 0.9);
    assert.ok(trackingQuality(person({ legVis: 0.1 }), squat.keyJoints) < MIN_QUALITY);
    assert.equal(trackingQuality(null, squat.keyJoints), 0);
  });

  it('names the body part it cannot see', () => {
    assert.match(lowQualityHint(person({ legVis: 0.1 })), /legs/);
  });
});

// ---------------------------------------------------------------- engine gate

const rad = (d: number) => (d * Math.PI) / 180;
const blank = (): Pt[] => Array.from({ length: KEYPOINT_COUNT }, () => ({ x: 0, y: 0, v: 0.05 }));
function squatPose(kneeDeg: number, leanDeg = 0, v = 0.9): Pt[] {
  const p = blank();
  const knee = { x: 300, y: 400, v };
  const a = rad(180 - kneeDeg);
  const hip = { x: knee.x - 100 * Math.sin(a), y: knee.y - 100 * Math.cos(a), v };
  p[15] = { x: 300, y: 500, v };
  p[13] = knee;
  p[11] = hip;
  p[5] = { x: hip.x + 150 * Math.sin(rad(leanDeg)), y: hip.y - 150 * Math.cos(rad(leanDeg)), v };
  return p;
}
function rep(e: WorkoutEngine, depth: number, lean: number, v: number) {
  for (const k of [175, depth, 175]) for (let i = 0; i < 12; i++) e.process(squatPose(k, k === depth ? lean : 0, v), 33);
}

describe('honest coaching gate', () => {
  it('judges form when tracking is clear', () => {
    const e = new WorkoutEngine(squat, { ...DEFAULT_SETTINGS, voice: false });
    e.start();
    rep(e, 85, 60, 0.9);
    assert.equal(e.reps, 1);
    assert.equal(e.tally.lean, 1);
    assert.equal(e.unscored, 0);
  });

  it('still counts reps but does not judge or score them when tracking is unsure', () => {
    // Joint scores just above the visibility cut-off (0.3) but below the confidence needed to judge.
    const e = new WorkoutEngine(squat, { ...DEFAULT_SETTINGS, voice: false });
    e.start();
    rep(e, 85, 60, 0.4);
    assert.ok(e.quality < MIN_QUALITY);
    assert.equal(e.reps, 1);
    assert.equal(e.tally.lean, undefined, 'no false "leaning" correction');
    assert.equal(e.scores.length, 0);
    assert.equal(e.unscored, 1);
    assert.equal(e.toRecord().unscored, 1);
  });
});
