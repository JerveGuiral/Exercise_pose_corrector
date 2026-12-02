import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { KEYPOINT_COUNT, type Pt } from '../src/core/landmarks';
import { averagePose, compareScans, flatten, measureFront, measureSide, scanSetup, scoreScan, type ScanRecord } from '../src/core/postureScan';

const blank = (): Pt[] => Array.from({ length: KEYPOINT_COUNT }, () => ({ x: 0, y: 0, v: 0.05 }));
const rad = (d: number) => (d * Math.PI) / 180;

/** Facing the camera: shoulders 100 px apart; right shoulder dropped by `tilt` degrees. */
function front(tilt = 0, headTilt = 0): Pt[] {
  const p = blank();
  p[5] = { x: 190, y: 250, v: 0.9 };
  p[6] = { x: 290, y: 250 + 100 * Math.tan(rad(tilt)), v: 0.9 };
  p[1] = { x: 230, y: 150, v: 0.9 };
  p[2] = { x: 250, y: 150 + 20 * Math.tan(rad(headTilt)), v: 0.9 };
  p[11] = { x: 205, y: 420, v: 0.9 };
  p[12] = { x: 275, y: 420, v: 0.9 };
  return p;
}

/** Side-on: ear `forward` degrees in front of the shoulder, torso leaning `lean` degrees. */
function side(forward = 5, lean = 0): Pt[] {
  const p = blank();
  const hip = { x: 300, y: 450, v: 0.9 };
  const sh = { x: hip.x + 180 * Math.sin(rad(lean)), y: hip.y - 180 * Math.cos(rad(lean)), v: 0.9 };
  p[11] = hip;
  p[5] = sh;
  p[3] = { x: sh.x + 80 * Math.sin(rad(forward)), y: sh.y - 80 * Math.cos(rad(forward)), v: 0.9 };
  return p;
}

describe('posture scan measurements', () => {
  it('measures shoulder and head tilt from the front', () => {
    const m = measureFront(front(6, 0));
    const sh = m.find((x) => x.id === 'shoulderTilt')!;
    assert.ok(Math.abs(sh.value - 6) < 0.2);
    assert.equal(sh.rating, 'fair');
    assert.equal(m.find((x) => x.id === 'headTilt')!.rating, 'good');
  });

  it('measures forward head and slouch from the side', () => {
    const m = measureSide(side(28, 18));
    assert.ok(Math.abs(m.find((x) => x.id === 'forwardHead')!.value - 28) < 0.5);
    assert.equal(m.find((x) => x.id === 'slouch')!.rating, 'fair');
  });

  it('scores great posture near 100 and poor posture much lower', () => {
    const good = scoreScan(front(0, 0), side(5, 2));
    const bad = scoreScan(front(9, 10), side(38, 24));
    assert.equal(good.score, 100);
    assert.equal(good.fix, 'general');
    assert.ok(bad.score < 60, `bad score ${bad.score}`);
  });

  it('suggests the fix routine for the weakest area', () => {
    assert.equal(scoreScan(front(0, 0), side(35, 2)).fix, 'head');
    assert.equal(scoreScan(front(0, 0), side(5, 22)).fix, 'slouch');
    assert.equal(scoreScan(front(9, 0), side(5, 2)).fix, 'tilt');
  });

  it('works with only one view', () => {
    const r = scoreScan(front(0, 0), null);
    assert.equal(r.metrics.every((m) => m.id !== 'forwardHead'), true);
    assert.equal(r.score, 100);
  });
});

describe('averaging and comparison', () => {
  it('averages steady frames and drops joints that were mostly unseen', () => {
    const a = side(10);
    const b = side(10);
    b[5] = { ...b[5], x: b[5].x + 4 };
    const avg = averagePose([a, b])!;
    assert.ok(Math.abs(avg[5].x - (a[5].x + 2)) < 1e-9);
    assert.equal(avg[16].v, 0);
    assert.equal(averagePose([]), null);
  });

  it('compares a new scan with an earlier one', () => {
    const rec = (score: number, fh: number): ScanRecord => ({
      id: String(score),
      date: '',
      score,
      metrics: scoreScan(null, side(fh, 2)).metrics,
      front: null,
      side: flatten(side(fh, 2)),
    });
    const c = compareScans(rec(60, 30), rec(85, 18));
    assert.equal(c.score, 25);
    assert.ok(c.metrics.find((m) => m.id === 'forwardHead')!.delta! < 0, 'forward head improved');
  });
});

describe('guided capture', () => {
  it('guides each view and accepts a good pose', () => {
    assert.equal(scanSetup(null, 'front').ok, false);
    assert.equal(scanSetup(front(), 'front').ok, true);
    assert.match(scanSetup(front(), 'side').hint, /sideways/i);
    assert.equal(scanSetup(side(), 'side').ok, true);
  });
});
