import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WorkoutEngine } from '../src/core/engine';
import { type Exercise, plank, posture, pushup, squat } from '../src/core/exercises';
import { KEYPOINT_COUNT, type Pt, angleAt, decodeMoveNet } from '../src/core/landmarks';
import { DEFAULT_SETTINGS, type WorkoutSettings } from '../src/core/models';

const rad = (d: number) => (d * Math.PI) / 180;
const blank = (): Pt[] => Array.from({ length: KEYPOINT_COUNT }, () => ({ x: 0, y: 0, v: 0.05 }));

/** Side-on person (left side visible) with the knee bent to `kneeDeg` and torso leaning `leanDeg` forward. */
function squatPose(kneeDeg: number, leanDeg = 0): Pt[] {
  const p = blank();
  const knee = { x: 300, y: 400, v: 0.9 };
  const ankle = { x: 300, y: 500, v: 0.9 };
  const a = rad(180 - kneeDeg);
  const hip = { x: knee.x - 100 * Math.sin(a), y: knee.y - 100 * Math.cos(a), v: 0.9 };
  const shoulder = { x: hip.x + 150 * Math.sin(rad(leanDeg)), y: hip.y - 150 * Math.cos(rad(leanDeg)), v: 0.9 };
  p[15] = ankle;
  p[13] = knee;
  p[11] = hip;
  p[5] = shoulder;
  return p;
}

/** Horizontal push-up/plank pose, left side visible. `hipDrop` > 0 sags the hips. */
function pushupPose(elbowDeg: number, hipDrop = 0): Pt[] {
  const p = blank();
  const shoulder = { x: 100, y: 300, v: 0.9 };
  const ankle = { x: 500, y: 320, v: 0.9 };
  const hip = { x: 300, y: 310 + hipDrop, v: 0.9 };
  const elbow = { x: 100, y: 380, v: 0.9 };
  const a = rad(180 - elbowDeg);
  const wrist = { x: elbow.x + 80 * Math.sin(a), y: elbow.y + 80 * Math.cos(a), v: 0.9 };
  Object.assign(p, { 5: shoulder, 7: elbow, 9: wrist, 11: hip, 15: ankle });
  return p;
}

function engine(ex: Exercise, s: Partial<WorkoutSettings> = {}) {
  return new WorkoutEngine(ex, { ...DEFAULT_SETTINGS, voice: false, ...s });
}

function feed(e: WorkoutEngine, pose: Pt[] | null, frames = 12, dt = 33) {
  for (let i = 0; i < frames; i++) e.process(pose, dt);
}

function squatRep(e: WorkoutEngine, depth = 85, lean = 0) {
  feed(e, squatPose(175));
  feed(e, squatPose(depth, lean));
  feed(e, squatPose(175));
}

describe('geometry', () => {
  it('measures right angles and straight lines', () => {
    assert.ok(Math.abs(angleAt({ x: 0, y: -1, v: 1 }, { x: 0, y: 0, v: 1 }, { x: 1, y: 0, v: 1 }) - 90) < 1e-9);
    assert.ok(Math.abs(angleAt({ x: 0, y: -1, v: 1 }, { x: 0, y: 0, v: 1 }, { x: 0, y: 1, v: 1 }) - 180) < 1e-9);
  });

  it('builds synthetic poses with the requested knee angle', () => {
    const p = squatPose(90);
    assert.ok(Math.abs(angleAt(p[11], p[13], p[15]) - 90) < 1e-6);
  });

  it('decodes MoveNet output ([y, x, score] per keypoint) into frame pixels', () => {
    const raw = new Array(51).fill(0);
    for (let i = 0; i < 17; i++) {
      raw[i * 3] = 0.5; // y
      raw[i * 3 + 1] = 0.25; // x
      raw[i * 3 + 2] = 0.8; // score
    }
    const pts = decodeMoveNet(raw, 480, 640);
    assert.ok(pts);
    assert.deepEqual(pts[0], { x: 120, y: 320, v: 0.8 });
  });

  it('reports no person when confidence is low', () => {
    assert.equal(decodeMoveNet(new Array(51).fill(0.05), 480, 640), null);
  });
});

describe('squat', () => {
  it('counts a full-depth rep as one clean rep', () => {
    const e = engine(squat);
    e.start();
    squatRep(e);
    assert.equal(e.reps, 1);
    assert.deepEqual(e.scores, [100]);
    assert.equal(e.partials, 0);
  });

  it('flags a shallow rep as partial and does not count it', () => {
    const e = engine(squat);
    e.start();
    squatRep(e, 125);
    assert.equal(e.reps, 0);
    assert.equal(e.partials, 1);
    assert.equal(e.tally.partial, 1);
  });

  it('ignores 1-frame tracking jitter and slight resting dips across 10 clean reps', () => {
    const e = engine(squat, { targetReps: 12, sets: 1 });
    e.start();
    for (let i = 0; i < 10; i++) {
      feed(e, squatPose(175), 12);
      feed(e, squatPose(135), 4);
      feed(e, squatPose(175), 1); // 1-frame spike mid-descent should not log a partial
      feed(e, squatPose(85), 10);
      feed(e, squatPose(175), 12);
      feed(e, squatPose(150), 3); // slight stance shift should not log a partial
    }
    assert.equal(e.cleanReps, 10);
    assert.equal(e.partials, 0);
  });

  it('lowers the score when leaning forward', () => {
    const e = engine(squat);
    e.start();
    squatRep(e, 85, 60);
    assert.equal(e.reps, 1);
    assert.ok(e.scores[0] < 100);
    assert.equal(e.tally.lean, 1);
    assert.deepEqual(e.topFaults, ['Leaning too far forward']);
  });

  it('ignores reps before Start', () => {
    const e = engine(squat);
    squatRep(e);
    assert.equal(e.reps, 0);
  });

  it('rests between sets, then starts the next set', () => {
    const e = engine(squat, { targetReps: 2, sets: 2, restSeconds: 1 });
    e.start();
    squatRep(e);
    squatRep(e);
    assert.equal(e.reps, 2);
    assert.equal(e.resting, true);
    assert.equal(e.restSecondsLeft, 1);
    feed(e, squatPose(175), 40); // 1.3 s
    assert.equal(e.resting, false);
    assert.equal(e.currentSet, 2);
    assert.equal(e.setReps, 0);
    squatRep(e);
    assert.equal(e.setReps, 1);
    assert.equal(e.reps, 3);
  });

  it('finishes the workout after the last set', () => {
    const e = engine(squat, { targetReps: 1, sets: 1 });
    e.start();
    squatRep(e);
    assert.equal(e.finished, true);
    const rec = e.toRecord(new Date('2026-10-06T00:00:00Z'));
    assert.equal(rec.amount, 1);
    assert.equal(rec.score, 100);
    assert.deepEqual(rec.repScores, [100]);
  });

  it('asks the user to step back when legs are not visible', () => {
    const e = engine(squat);
    const p = squatPose(175);
    p[13].v = p[15].v = p[11].v = 0.05;
    feed(e, p, 1);
    assert.match(e.banner, /Step back/);
  });

  it('handles frames with no person', () => {
    const e = engine(squat);
    feed(e, null, 1);
    assert.match(e.banner, /No one detected/);
    assert.equal(e.points, null);
  });
});

describe('push-up', () => {
  it('counts a rep and detects sagging hips', () => {
    const e = engine(pushup);
    e.start();
    feed(e, pushupPose(170));
    feed(e, pushupPose(80, 60));
    feed(e, pushupPose(170));
    assert.equal(e.reps, 1);
    assert.equal(e.tally.sag, 1);
  });

  it('asks for a push-up position when standing', () => {
    const e = engine(pushup);
    feed(e, squatPose(175).map((q, i) => (i === 7 || i === 9 ? { x: q.x, y: q.y + 50, v: 0.9 } : q)), 1);
    assert.match(e.banner, /push-up position|side-on/);
  });
});

describe('plank', () => {
  it('only counts time while the body is straight', () => {
    const e = engine(plank, { holdSeconds: 60 });
    e.start();
    feed(e, pushupPose(90), 30, 100); // 3 s good
    const held = e.holdMs;
    assert.ok(held > 2500 && held <= 3000, `held ${held}`);
    feed(e, pushupPose(90, 80), 30, 100); // 3 s sagging
    assert.ok(e.holdMs - held < 500, 'timer should stop while sagging');
    assert.ok(e.badMs > 2000);
    assert.equal(e.breaks, 1);
  });
});

describe('posture', () => {
  function frontPose(headDrop = 0, tilt = 0): Pt[] {
    const p = blank();
    p[0] = { x: 200, y: 100 + headDrop, v: 0.9 };
    p[1] = { x: 185, y: 90 + headDrop, v: 0.9 };
    p[2] = { x: 215, y: 90 + headDrop, v: 0.9 };
    p[5] = { x: 140, y: 200, v: 0.9 };
    p[6] = { x: 260, y: 200 + tilt, v: 0.9 };
    return p;
  }

  it('detects slouching relative to the calibrated posture', () => {
    const e = engine(posture);
    feed(e, frontPose(), 3);
    e.calibratePosture();
    assert.ok(e.ctx.postureBaseline !== undefined);
    e.start();
    feed(e, frontPose(), 30, 100);
    assert.equal(e.goodPercent, 100);
    feed(e, frontPose(40), 30, 100);
    assert.ok(e.activeFaults.has('slouch'));
    assert.ok((e.goodPercent ?? 100) < 70);
  });

  it('detects uneven shoulders', () => {
    const e = engine(posture);
    e.start();
    feed(e, frontPose(0, 30), 10);
    assert.ok(e.activeFaults.has('tilt'));
  });
});

describe('rep replay clips', () => {
  it('keeps the best and worst rep as skeleton frames', () => {
    const e = engine(squat, { targetReps: 5, sets: 1 });
    e.start();
    squatRep(e);
    squatRep(e, 85, 60);
    assert.equal(e.bestClip?.score, 100);
    assert.ok((e.worstClip?.score ?? 100) < 100);
    assert.deepEqual(e.worstClip?.faults, ['lean']);
    const f = e.bestClip!.frames[0];
    assert.equal(f.pts.length, 17 * 3);
    assert.ok(e.bestClip!.frames.length >= 3);
  });

  it('records nothing for partial reps or before Start', () => {
    const e = engine(squat);
    squatRep(e);
    e.start();
    squatRep(e, 125);
    assert.equal(e.bestClip, null);
  });

  it('reports whether the person is positioned', () => {
    const e = engine(squat);
    feed(e, squatPose(175), 2);
    assert.equal(e.positioned, true);
    feed(e, null, 1);
    assert.equal(e.positioned, false);
  });
});
