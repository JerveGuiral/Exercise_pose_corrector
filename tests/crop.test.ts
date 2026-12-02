import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { type Crop, FULL_CROP, blendCrop, cropToSquare, nextCrop, sampleCrop } from '../src/camera/crop';

/** [y, x, score] × 17 for a standing person in square coords. */
function person(cx: number, top: number, height: number, score = 0.9): number[] {
  const kp: number[] = [];
  const at = (fx: number, fy: number) => kp.push(top + fy * height, cx + fx * height, score);
  at(0, 0.05); at(-0.02, 0.04); at(0.02, 0.04); at(-0.04, 0.05); at(0.04, 0.05);
  at(-0.12, 0.2); at(0.12, 0.2); at(-0.15, 0.37); at(0.15, 0.37); at(-0.16, 0.5); at(0.16, 0.5);
  at(-0.08, 0.53); at(0.08, 0.53); at(-0.08, 0.76); at(0.08, 0.76); at(-0.08, 1); at(0.08, 1);
  return kp;
}
const inside = (c: Crop, kp: number[]) => {
  for (let i = 0; i < 17; i++) {
    const y = kp[i * 3], x = kp[i * 3 + 1];
    if (x < c[0] || x > c[0] + c[2] || y < c[1] || y > c[1] + c[2]) return false;
  }
  return true;
};

describe('smart crop', () => {
  it('zooms in on a small, distant person and keeps every joint inside', () => {
    const kp = person(0.5, 0.35, 0.4);
    const c = nextCrop(kp);
    assert.ok(c[2] < 0.7, `crop ${c[2]}`);
    assert.ok(inside(c, kp));
  });

  it('uses the whole image for a tall person or when the torso is not visible', () => {
    assert.deepEqual(nextCrop(person(0.5, 0.02, 0.96)), FULL_CROP);
    const noHips = person(0.5, 0.3, 0.4);
    noHips[11 * 3 + 2] = noHips[12 * 3 + 2] = 0.05;
    assert.deepEqual(nextCrop(noHips), FULL_CROP);
    assert.deepEqual(nextCrop(new Array(51).fill(0)), FULL_CROP);
  });

  it('maps model output in the crop back to the square image', () => {
    const c: Crop = [0.2, 0.3, 0.5];
    const v = new Array(51).fill(0);
    v[0] = 0.5; v[1] = 0.5; v[2] = 0.8; // nose at crop centre
    const sq = cropToSquare(v, c);
    assert.deepEqual(sq.slice(0, 3), [0.55, 0.45, 0.8]);
  });

  it('round-trips: a person found in the crop maps back to where they are', () => {
    const kp = person(0.4, 0.3, 0.45);
    const c = nextCrop(kp);
    // What the model would report inside the crop…
    const inCrop = kp.map((v, i) => (i % 3 === 0 ? (v - c[1]) / c[2] : i % 3 === 1 ? (v - c[0]) / c[2] : v));
    const back = cropToSquare(inCrop, c);
    back.forEach((v, i) => assert.ok(Math.abs(v - kp[i]) < 1e-9));
  });

  it('grows immediately but shrinks gently', () => {
    const small: Crop = [0.3, 0.3, 0.4];
    const big: Crop = [0.2, 0.2, 0.6];
    assert.deepEqual(blendCrop(small, big), big);
    const s = blendCrop(big, small);
    assert.ok(s[2] > 0.4 && s[2] < 0.6);
  });

  it('samples the crop pixels (and black outside the image), with optional 180° flip', () => {
    const res = 4;
    const src = new Uint8Array(res * res * 3);
    for (let i = 0; i < res * res; i++) src.fill(i, i * 3, i * 3 + 3); // pixel value = its index
    const dst = new Uint8Array(2 * 2 * 3);
    sampleCrop(src, res, dst, 2, [0.5, 0.5, 0.5], false); // bottom-right 2×2 quadrant
    assert.deepEqual([dst[0], dst[3], dst[6], dst[9]], [10, 11, 14, 15]);
    sampleCrop(src, res, dst, 2, [0.5, 0.5, 0.5], true);
    assert.deepEqual([dst[0], dst[3], dst[6], dst[9]], [5, 4, 1, 0]);
    sampleCrop(src, res, dst, 2, [-0.5, -0.5, 1], false); // half outside: top-left is padding
    assert.deepEqual([dst[0], dst[9]], [0, 5]);
  });
});
