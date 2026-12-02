import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { OneEuro, PoseSmoother } from '../src/core/filters';
import type { Pt } from '../src/core/landmarks';

const pose = (dx = 0, v = 0.9): Pt[] =>
  Array.from({ length: 17 }, (_, i) => ({ x: 100 + (i % 4) * 30 + dx, y: 50 + i * 20, v }));

describe('keypoint smoothing', () => {
  it('removes most jitter while a joint is still', () => {
    const f = new OneEuro();
    let maxDev = 0;
    for (let i = 0; i < 120; i++) {
      const noisy = 200 + (i % 2 ? 4 : -4); // ±4 px flicker
      const out = f.filter(noisy, 1 / 30, 80);
      if (i > 10) maxDev = Math.max(maxDev, Math.abs(out - 200));
    }
    assert.ok(maxDev < 1.6, `still jitter ${maxDev.toFixed(2)} px`);
  });

  it('keeps up with fast movement (little lag)', () => {
    const f = new OneEuro();
    let out = 0;
    for (let i = 0; i <= 15; i++) out = f.filter(i * 16, 1 / 30, 80); // 6 shoulder-widths/s
    assert.ok(240 - out < 24, `lag ${(240 - out).toFixed(1)} px`);
  });

  it('behaves the same at 15 and 30 fps', () => {
    const run = (fps: number) => {
      const f = new OneEuro();
      let out = 0;
      for (let t = 0; t <= 0.5; t += 1 / fps) out = f.filter(t * 200, 1 / fps, 80);
      return out;
    };
    assert.ok(Math.abs(run(15) - run(30)) < 12);
  });

  it('holds a briefly lost joint in place, then lets it go', () => {
    const s = new PoseSmoother();
    s.smooth(pose(), 33);
    s.smooth(pose(), 33);
    const lost = pose();
    lost[9] = { x: 900, y: 900, v: 0.05 }; // wrist jumps to a random spot with low confidence
    const a = s.smooth(lost, 33);
    assert.ok(Math.abs(a[9].x - pose()[9].x) < 1 && a[9].v > 0.3, 'held');
    let last = a;
    for (let i = 0; i < 6; i++) last = s.smooth(lost, 33);
    assert.ok(last[9].v < 0.3, 'released after a few frames');
  });
});
