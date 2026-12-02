/**
 * MoveNet "smart crop" tracking (the method Google recommends for MoveNet): instead of squeezing
 * the whole tall camera frame into the model's 192×192 input, each frame feeds a square crop
 * centred on where the body was in the previous frame. The person fills much more of the input,
 * so wrists, ankles and faces are found far more reliably, especially 2–3 m from the camera.
 *
 * Everything here runs on the camera thread ('worklet') and is also plain TypeScript, so it is
 * unit tested in Node. Coordinates are in the upright square ("contain") image, 0..1.
 */

/** [left, top, size] of the square crop, in square-image units (0..1). [0, 0, 1] = whole image. */
export type Crop = [number, number, number];

export const FULL_CROP: Crop = [0, 0, 1];

const MIN_SCORE = 0.2;
/** Crops bigger than this just use the whole image (faster path, same result). */
const FULL_IF_ABOVE = 0.94;
const MIN_SIZE = 0.22;

/**
 * Copies a square crop of a res×res RGB image into an out×out RGB input (nearest neighbour).
 * Pixels outside the image become black (MoveNet's own padding). `flip` reads the source rotated
 * 180° (some Android cameras deliver portrait frames upside down after resizing).
 */
export function sampleCrop(src: Uint8Array, res: number, dst: Uint8Array, out: number, crop: Crop, flip: boolean): void {
  'worklet';
  const x0 = crop[0] * res;
  const y0 = crop[1] * res;
  const step = (crop[2] * res) / out;
  const cols = new Int32Array(out);
  for (let i = 0; i < out; i++) {
    const sx = Math.floor(x0 + (i + 0.5) * step);
    cols[i] = sx < 0 || sx >= res ? -1 : (flip ? res - 1 - sx : sx) * 3;
  }
  let d = 0;
  for (let j = 0; j < out; j++) {
    const sy = Math.floor(y0 + (j + 0.5) * step);
    if (sy < 0 || sy >= res) {
      dst.fill(0, d, d + out * 3);
      d += out * 3;
      continue;
    }
    const row = (flip ? res - 1 - sy : sy) * res * 3;
    for (let i = 0; i < out; i++) {
      const c = cols[i];
      if (c < 0) {
        dst[d] = 0;
        dst[d + 1] = 0;
        dst[d + 2] = 0;
      } else {
        const s = row + c;
        dst[d] = src[s];
        dst[d + 1] = src[s + 1];
        dst[d + 2] = src[s + 2];
      }
      d += 3;
    }
  }
}

/** Model output (y, x in the crop) → square-image coordinates, in place. Keeps [y, x, score] order. */
export function cropToSquare(values: ArrayLike<number>, crop: Crop): number[] {
  'worklet';
  const out: number[] = [];
  for (let i = 0; i < 17; i++) {
    out.push(crop[1] + values[i * 3] * crop[2], crop[0] + values[i * 3 + 1] * crop[2], values[i * 3 + 2]);
  }
  return out;
}

/**
 * Where to crop next frame, from this frame's keypoints ([y, x, score] × 17, square coords).
 * Centred on the hips, big enough for 1.9× the torso and 1.2× the farthest visible joint, so
 * arms and legs stay inside even when they move fast. Falls back to the whole image when the
 * torso isn't visible (desk / upper-body views, or nobody there).
 */
export function nextCrop(kp: ArrayLike<number>): Crop {
  'worklet';
  const y = (i: number) => kp[i * 3];
  const x = (i: number) => kp[i * 3 + 1];
  const ok = (i: number) => kp[i * 3 + 2] > MIN_SCORE;
  if (!(ok(11) || ok(12)) || !(ok(5) || ok(6))) return [0, 0, 1];
  let cx: number;
  let cy: number;
  if (ok(11) && ok(12)) {
    cx = (x(11) + x(12)) / 2;
    cy = (y(11) + y(12)) / 2;
  } else {
    const h = ok(11) ? 11 : 12;
    cx = x(h);
    cy = y(h);
  }
  let torso = 0;
  for (const j of [5, 6, 11, 12]) if (ok(j)) torso = Math.max(torso, Math.abs(cy - y(j)), Math.abs(cx - x(j)));
  let body = 0;
  for (let j = 0; j < 17; j++) if (ok(j)) body = Math.max(body, Math.abs(cy - y(j)), Math.abs(cx - x(j)));
  let half = Math.max(torso * 1.9, body * 1.2);
  half = Math.min(half, Math.max(cx, 1 - cx, cy, 1 - cy));
  half = Math.max(half, MIN_SIZE / 2);
  if (half * 2 >= FULL_IF_ABOVE) return [0, 0, 1];
  return [cx - half, cy - half, half * 2];
}

/**
 * Eases from the previous crop to the new one: grows at once (never cut off a limb that moved
 * out), shrinks and slides gently (no jitter). A full-image crop is taken immediately.
 */
export function blendCrop(prev: Crop, next: Crop): Crop {
  'worklet';
  // Growing (or switching to/from the whole image): take the new crop as is.
  if (next[2] >= 1 || prev[2] >= 1 || next[2] > prev[2]) return next;
  const pcx = prev[0] + prev[2] / 2;
  const pcy = prev[1] + prev[2] / 2;
  const ncx = next[0] + next[2] / 2;
  const ncy = next[1] + next[2] / 2;
  const size = prev[2] * 0.75 + next[2] * 0.25;
  const cx = pcx + (ncx - pcx) * 0.6;
  const cy = pcy + (ncy - pcy) * 0.6;
  return [cx - size / 2, cy - size / 2, size];
}
