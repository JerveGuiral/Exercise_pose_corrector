import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WorkoutEngine } from '../src/core/engine';
import { posture } from '../src/core/exercises';
import { KEYPOINT_COUNT, type Pt } from '../src/core/landmarks';
import { DEFAULT_SETTINGS } from '../src/core/models';

function frontPose(headDrop = 0): Pt[] {
  const p: Pt[] = Array.from({ length: KEYPOINT_COUNT }, () => ({ x: 0, y: 0, v: 0.05 }));
  p[0] = { x: 200, y: 100 + headDrop, v: 0.9 };
  p[1] = { x: 185, y: 90 + headDrop, v: 0.9 };
  p[2] = { x: 215, y: 90 + headDrop, v: 0.9 };
  p[5] = { x: 140, y: 200, v: 0.9 };
  p[6] = { x: 260, y: 200, v: 0.9 };
  return p;
}

function setup() {
  const e = new WorkoutEngine(posture, { ...DEFAULT_SETTINGS, voice: false });
  const alerts: number[] = [];
  let t = 0;
  e.onSignal = (s) => {
    if (s === 'faulty') alerts.push(t);
  };
  /** Feeds `sec` seconds at 5 frames a second (desk mode's rate). */
  const run = (pose: Pt[], sec: number) => {
    for (let i = 0; i < sec * 5; i++) {
      t += 200;
      e.process(pose, 200);
    }
  };
  return { e, alerts, run };
}

describe('posture calibration', () => {
  it('reports the new baseline so it can be saved, and refuses when it cannot measure', () => {
    const { e, run } = setup();
    const saved: number[] = [];
    e.onCalibrated = (r) => saved.push(r);
    assert.equal(e.calibratePosture(), false, 'no frame seen yet');
    run(frontPose(), 1);
    assert.equal(e.calibratePosture(), true);
    assert.equal(saved.length, 1);
    assert.equal(e.ctx.postureBaseline, saved[0]);
  });

  it('uses a saved baseline without calibrating again', () => {
    const { e, run } = setup();
    run(frontPose(), 1);
    const baseline = e.ctx.lastFrontRatio as number;
    const next = setup();
    next.e.ctx.postureBaseline = baseline;
    next.e.start();
    next.run(frontPose(40), 3);
    assert.ok(next.e.activeFaults.has('slouch'));
  });
});

describe('posture alerts', () => {
  it('waits a while before alerting, and does not repeat quickly', () => {
    const { e, alerts, run } = setup();
    e.ctx.postureBaseline = 0.83;
    e.start();
    run(frontPose(40), 6);
    assert.equal(alerts.length, 0, 'no alert in the first few seconds');
    run(frontPose(40), 30);
    assert.ok(alerts.length >= 1 && alerts.length <= 2, `alerts: ${alerts.length}`);
  });

  it('desk mode: runs at 5 frames a second, alerts only after 30 s, then at most once a minute', () => {
    const { e, alerts, run } = setup();
    e.ctx.postureBaseline = 0.83;
    e.alertAfterMs = 30000;
    e.alertEveryMs = 60000;
    e.monitorMinutes = 60;
    e.start();
    run(frontPose(40), 25);
    assert.equal(alerts.length, 0);
    run(frontPose(40), 10);
    assert.equal(alerts.length, 1);
    run(frontPose(40), 50);
    assert.equal(alerts.length, 1, 'not again within a minute');
    assert.ok(Math.abs(e.goodMs + e.badMs - 85000) < 1, 'time counts fully at 5 fps');
    assert.match(e.setProgress, /\/ 60:00$/);
  });

  it('sitting tall again resets the slouch timer', () => {
    const { e, alerts, run } = setup();
    e.ctx.postureBaseline = 0.83;
    e.alertAfterMs = 30000;
    e.start();
    run(frontPose(40), 20);
    run(frontPose(), 5);
    run(frontPose(40), 20);
    assert.equal(alerts.length, 0);
  });
});
