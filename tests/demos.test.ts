import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { demoClip, hasDemo } from '../src/core/demos';
import { EXERCISES, exerciseById } from '../src/core/exercises';
import { KEYPOINT_COUNT, type Pt } from '../src/core/landmarks';

const toPts = (flat: number[]): Pt[] => Array.from({ length: KEYPOINT_COUNT }, (_, i) => ({ x: flat[i * 3], y: flat[i * 3 + 1], v: flat[i * 3 + 2] }));

describe('exercise demos', () => {
  it('every exercise has a looping demo with 17 points per frame', () => {
    for (const e of EXERCISES) {
      assert.ok(hasDemo(e.id), e.id);
      const clip = demoClip(e.id)!;
      assert.ok(clip.frames.length > 20, e.id);
      for (const f of clip.frames) assert.equal(f.pts.length, KEYPOINT_COUNT * 3);
    }
  });

  it('frames move smoothly (no jumps between consecutive frames)', () => {
    for (const e of EXERCISES) {
      const frames = demoClip(e.id)!.frames;
      for (let i = 1; i < frames.length; i++) {
        let maxStep = 0;
        for (let k = 0; k < frames[i].pts.length; k += 3) {
          maxStep = Math.max(maxStep, Math.hypot(frames[i].pts[k] - frames[i - 1].pts[k], frames[i].pts[k + 1] - frames[i - 1].pts[k + 1]));
        }
        assert.ok(maxStep < 40, `${e.id} frame ${i} jumps ${maxStep.toFixed(1)}px`);
      }
    }
  });

  // The demo is only useful if it shows *correct* form: the app's own exercise rules
  // must accept the demo's key poses without flagging a fault.
  it('demo poses pass the app’s own form checks', () => {
    // Chin tuck and posture deliberately start from the fault to show the correction, so only
    // their end pose must be clean (frame 19 = first key pose's pause + one transition).
    const checks: Record<string, number[]> = {
      squat: [0, 19], pushup: [0, 19], press: [0, 19], jack: [0, 19], plank: [0, 19], yraise: [0, 19], chintuck: [19], posture: [19],
      kneepushup: [0, 19], sumosquat: [0, 19], bridge: [0, 19], dip: [0, 19], sidelunge: [0, 19, 38, 57], wallsit: [0, 29],
      highknees: [0, 19], climber: [0, 19], sideplank: [0, 29], neckstretch: [19], shrug: [0, 19], sidebend: [0, 19],
    };
    for (const [id, idx] of Object.entries(checks)) {
      const e = exerciseById(id);
      const frames = demoClip(id)!.frames;
      for (const f of idx.map((i) => frames[i])) {
        const r = e.read(toPts(f.pts), {});
        assert.equal(r.need, undefined, `${id}: ${r.need}`);
        assert.deepEqual(r.faults.map((x) => x.id), [], `${id} flagged ${r.faults.map((x) => x.id)}`);
      }
    }
  });

  it('rep demos reach the exercise’s full range', () => {
    for (const id of EXERCISES.filter((x) => x.kind === 'reps').map((x) => x.id)) {
      const e = exerciseById(id);
      const frames = demoClip(id)!.frames;
      const ctx = {};
      const metrics = frames.map((f) => e.read(toPts(f.pts), ctx).metric);
      assert.ok(metrics.some((m) => e.isActive!(m)), `${id} never reaches full depth`);
      assert.ok(metrics.some((m) => e.isRest!(m)), `${id} never returns to start`);
    }
  });
});
