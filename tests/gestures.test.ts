import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkFraming } from '../src/core/framing';
import { HANDS_UP_MS, HANDS_UP_PAUSE_MS, HandsUpDetector, STILL_MS, StillnessDetector, handsUp } from '../src/core/gestures';
import type { Pt } from '../src/core/landmarks';

const W = 480;
const H = 640;

/** A person standing facing the camera, centred, head at y≈80 and feet at y≈560. */
function standing(opts: { dx?: number; scale?: number; armsUp?: boolean } = {}): Pt[] {
  const { dx = 0, scale = 1, armsUp = false } = opts;
  const cx = 240 + dx;
  const P = (x: number, y: number, v = 0.9): Pt => ({ x: cx + x * scale, y: 320 + (y - 320) * scale, v });
  return [
    P(0, 80), P(-8, 72), P(8, 72), P(-18, 80), P(18, 80), // nose, eyes, ears
    P(-50, 150), P(50, 150), // shoulders
    armsUp ? P(-60, 90) : P(-60, 230), armsUp ? P(60, 90) : P(60, 230), // elbows
    armsUp ? P(-55, 30) : P(-62, 300), armsUp ? P(55, 30) : P(62, 300), // wrists
    P(-35, 320), P(35, 320), // hips
    P(-35, 440), P(35, 440), // knees
    P(-35, 560), P(35, 560), // ankles
  ];
}
const hide = (p: Pt[], ids: number[]) => p.map((q, i) => (ids.includes(i) ? { ...q, v: 0.05 } : q));

describe('hands-up gesture', () => {
  it('recognises both hands above the head', () => {
    assert.equal(handsUp(standing({ armsUp: true })), true);
    assert.equal(handsUp(standing()), false);
  });

  it('ignores one hand up', () => {
    const p = standing({ armsUp: true });
    p[10] = { ...standing()[10] };
    assert.equal(handsUp(p), false);
  });

  it('fires once after holding, then needs the hands lowered', () => {
    const d = new HandsUpDetector();
    const up = standing({ armsUp: true });
    let fired = 0;
    for (let t = 0; t < HANDS_UP_MS + 100; t += 33) if (d.update(up, 33)) fired++;
    assert.equal(fired, 1);
    // Keeping the hands up does not fire again.
    for (let t = 0; t < 4000; t += 33) if (d.update(up, 33)) fired++;
    assert.equal(fired, 1);
    // Lower, then raise again after the cooldown → fires again.
    for (let t = 0; t < 3000; t += 33) d.update(standing(), 33);
    for (let t = 0; t < HANDS_UP_MS + 100; t += 33) if (d.update(up, 33)) fired++;
    assert.equal(fired, 2);
  });

  it('does not fire on a brief raise', () => {
    const d = new HandsUpDetector();
    let fired = false;
    for (let t = 0; t < HANDS_UP_MS / 2; t += 33) fired ||= d.update(standing({ armsUp: true }), 33);
    for (let t = 0; t < 1000; t += 33) fired ||= d.update(standing(), 33);
    assert.equal(fired, false);
  });
});

describe('stillness auto-start', () => {
  it('fires once after standing still in position', () => {
    const d = new StillnessDetector();
    let fired = 0;
    for (let t = 0; t < STILL_MS + 500; t += 33) if (d.update(standing(), true, 33)) fired++;
    assert.equal(fired, 1);
  });

  it('waits while the person is moving', () => {
    const d = new StillnessDetector();
    let fired = false;
    for (let t = 0, i = 0; t < STILL_MS * 2; t += 33, i++) fired ||= d.update(standing({ dx: (i % 2) * 20 }), true, 33);
    assert.equal(fired, false);
  });

  it('waits until the exercise says the person is positioned', () => {
    const d = new StillnessDetector();
    let fired = false;
    for (let t = 0; t < STILL_MS * 2; t += 33) fired ||= d.update(standing(), false, 33);
    assert.equal(fired, false);
  });
});

describe('framing check', () => {
  it('is happy with a centred full body', () => {
    assert.equal(checkFraming(standing(), W, H, 'full').ok, true);
  });

  it('asks to step in when nobody is there', () => {
    assert.match(checkFraming(null, W, H, 'full').hint, /can't see you/);
  });

  it('asks to step back when the feet are cut off', () => {
    const r = checkFraming(hide(standing(), [15, 16]), W, H, 'full');
    assert.equal(r.ok, false);
    assert.match(r.hint, /feet/);
  });

  it('tells the person which way to move when cut off at a side', () => {
    // Body pushed to the image's left edge → the person's right → step to their left.
    assert.match(checkFraming(standing({ dx: -220 }), W, H, 'full').hint, /to your left/);
    assert.match(checkFraming(standing({ dx: 220 }), W, H, 'full').hint, /to your right/);
  });

  it('asks to come closer when tiny in the frame', () => {
    assert.match(checkFraming(standing({ scale: 0.3 }), W, H, 'full').hint, /closer/);
  });

  it('only needs head and shoulders for upper-body exercises', () => {
    const p = hide(standing({ scale: 1 }), [11, 12, 13, 14, 15, 16]);
    assert.equal(checkFraming(p, W, H, 'upper').ok, true);
    assert.equal(checkFraming(p, W, H, 'full').ok, false);
  });
});

describe('pause needs a longer hold', () => {
  it('does not pause on a ~1 s hands-up mid-set, but does after 1.5 s', () => {
    const d = new HandsUpDetector();
    let fired = false;
    for (let t = 0; t < 1100; t += 33) fired ||= d.update(standing({ armsUp: true }), 33, HANDS_UP_PAUSE_MS);
    assert.equal(fired, false);
    for (let t = 0; t < 600; t += 33) fired ||= d.update(standing({ armsUp: true }), 33, HANDS_UP_PAUSE_MS);
    assert.equal(fired, true);
  });
});
