import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SegmentLengths, angle3d, depthOf, segOf } from '../src/core/depth';
import { WorkoutEngine } from '../src/core/engine';
import { proneFacing, pushup, squat } from '../src/core/exercises';
import { KEYPOINT_COUNT, type Pt, angleAt } from '../src/core/landmarks';
import { DEFAULT_SETTINGS } from '../src/core/models';
import { detectFacing } from '../src/core/setup';

const rad = (d: number) => (d * Math.PI) / 180;
type V3 = [number, number, number];

/**
 * Projects a body described in body axes (lateral, forward, up; metres) onto an orthographic
 * camera. yaw 0 = facing the camera, 90 = side-on.
 */
function project(points: Record<number, { l: number; f: number; u: number }>, yawDeg: number): Pt[] {
  const y = rad(yawDeg);
  const F: V3 = [Math.sin(y), 0, -Math.cos(y)];
  const L: V3 = [Math.cos(y), 0, Math.sin(y)];
  const p: Pt[] = Array.from({ length: KEYPOINT_COUNT }, () => ({ x: 0, y: 0, v: 0.05 }));
  for (const [k, q] of Object.entries(points)) {
    const X = q.l * L[0] + q.f * F[0];
    const Y = -q.u;
    p[Number(k)] = { x: 240 + 400 * X, y: 560 + 400 * Y, v: 0.9 };
  }
  return p;
}

/** A squat with the true knee angle `knee` (3D), shins tilting forward as the knees bend. */
function squat3d(knee: number, yaw: number): Pt[] {
  const shank = 0.42;
  const thigh = 0.45;
  const alpha = rad((180 - knee) / 3);
  const phi = Math.atan2(-Math.cos(alpha), -Math.sin(alpha));
  const kf = shank * Math.sin(alpha);
  const ku = shank * Math.cos(alpha);
  const hf = kf + thigh * Math.cos(phi - rad(knee));
  const hu = ku + thigh * Math.sin(phi - rad(knee));
  const lean = rad((180 - knee) / 3);
  const sf = hf + 0.5 * Math.sin(lean);
  const su = hu + 0.5 * Math.cos(lean);
  const pts: Record<number, { l: number; f: number; u: number }> = {};
  for (const [side, sgn] of [[0, -1], [1, 1]] as const) {
    pts[15 + side] = { l: 0.12 * sgn, f: 0, u: 0 };
    pts[13 + side] = { l: 0.12 * sgn, f: kf, u: ku };
    pts[11 + side] = { l: 0.1 * sgn, f: hf, u: hu };
    pts[5 + side] = { l: 0.18 * sgn, f: sf, u: su };
  }
  return project(pts, yaw);
}

/** Push-up seen head-on from the floor: forearms vertical, upper arm swinging forward as elbows bend. */
function pushupFacing(elbow: number): Pt[] {
  const fore = 0.28;
  const upper = 0.3;
  const b = rad(180 - elbow);
  const pts: Record<number, { l: number; f: number; u: number }> = {};
  for (const [side, sgn] of [[0, -1], [1, 1]] as const) {
    pts[9 + side] = { l: 0.2 * sgn, f: 0, u: 0 };
    pts[7 + side] = { l: 0.2 * sgn, f: 0, u: fore };
    pts[5 + side] = { l: 0.18 * sgn, f: upper * Math.sin(b), u: fore + upper * Math.cos(b) };
  }
  pts[0] = { l: 0, f: 0.25, u: fore + upper + 0.1 };
  return project(pts, 0);
}

function learn(poses: Pt[][]): SegmentLengths {
  const lens = new SegmentLengths();
  for (const p of poses) lens.update(p, 33);
  return lens;
}

describe('limb lengths', () => {
  it('maps joint pairs to segments in either order', () => {
    assert.equal(segOf(11, 13), 'thigh');
    assert.equal(segOf(16, 14), 'shank');
    assert.equal(segOf(5, 11), undefined);
  });

  it('remembers the longest recent length and forgets it after a few seconds', () => {
    const lens = new SegmentLengths();
    lens.update(squat3d(178, 0), 33);
    const standing = lens.get('thigh');
    assert.ok(Math.abs(standing - 0.45 * 400) < 3, String(standing));
    lens.update(squat3d(90, 0), 33);
    assert.equal(lens.get('thigh'), standing, 'a foreshortened thigh does not shrink the estimate');
    for (let i = 0; i < 300; i++) lens.update(squat3d(90, 0), 33);
    assert.ok(lens.get('thigh') < standing * 0.6, 'old lengths expire');
  });

  it('gives no depth for a limb at full length', () => {
    assert.equal(depthOf(100, 100), 0);
    assert.equal(depthOf(50, 0), 0);
    assert.ok(depthOf(0, 100) > 99);
  });
});

describe('angles from any camera angle', () => {
  for (const yaw of [0, 45, 90]) {
    for (const knee of [90, 120]) {
      it(`recovers a ${knee}° knee at ${yaw}° yaw`, () => {
        const lens = learn([squat3d(178, yaw)]);
        const p = squat3d(knee, yaw);
        const est = angle3d(p[11], p[13], p[15], lens.of(11, 13), lens.of(15, 13));
        assert.ok(Math.abs(est - knee) <= 15, `estimated ${est.toFixed(1)}°`);
      });
    }
  }

  it('shows why this matters: the flat 2D angle barely moves facing the camera', () => {
    const p = squat3d(90, 0);
    assert.ok(angleAt(p[11], p[13], p[15]) > 150);
  });

  it('falls back to the 2D angle without known lengths', () => {
    const p = squat3d(100, 90);
    assert.equal(angle3d(p[11], p[13], p[15], 0, 0), angleAt(p[11], p[13], p[15]));
  });
});

describe('training facing the phone', () => {
  const run = (e: WorkoutEngine, poses: Pt[], frames = 20) => {
    for (let i = 0; i < frames; i++) e.process(poses, 33);
  };

  it('counts squats done facing the camera', () => {
    const e = new WorkoutEngine(squat, { ...DEFAULT_SETTINGS, voice: false });
    e.start();
    for (let r = 0; r < 3; r++) {
      run(e, squat3d(178, 0));
      run(e, squat3d(85, 0));
      run(e, squat3d(178, 0));
    }
    assert.equal(detectFacing(squat3d(178, 0)), 'front');
    assert.equal(e.reps, 3);
    assert.equal(e.partials, 0);
  });

  it('counts squats from a diagonal', () => {
    const e = new WorkoutEngine(squat, { ...DEFAULT_SETTINGS, voice: false });
    e.start();
    run(e, squat3d(178, 45));
    run(e, squat3d(85, 45));
    run(e, squat3d(178, 45));
    assert.equal(e.reps, 1);
  });

  it('recognises a push-up seen head-on and counts it', () => {
    assert.ok(proneFacing(pushupFacing(175)));
    const e = new WorkoutEngine(pushup, { ...DEFAULT_SETTINGS, voice: false });
    e.start();
    for (let r = 0; r < 2; r++) {
      run(e, pushupFacing(175));
      run(e, pushupFacing(80));
      run(e, pushupFacing(175));
    }
    assert.equal(e.reps, 2);
  });

  it('does not mistake standing for a head-on push-up', () => {
    assert.equal(proneFacing(squat3d(178, 0)), false);
  });
});
