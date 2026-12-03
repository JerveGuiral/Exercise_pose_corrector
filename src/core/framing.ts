/**
 * Live camera setup check: tells people how to move so the right body parts are in frame.
 * Fixes the #1 complaint about camera fitness apps ("it can't see me").
 * Pure TypeScript, unit tested in Node.
 */
import { type Pt, VISIBLE } from './landmarks';

export type Framing = { ok: boolean; hint: string };
export type View = 'full' | 'upper';

const HEAD = [0, 1, 2, 3, 4];
const SHOULDERS = [5, 6];
const HIPS = [11, 12];
const KNEES = [13, 14];
const FEET = [15, 16];

const seen = (p: Pt[], ids: number[], need = 1) => ids.filter((i) => p[i].v >= VISIBLE).length >= need;

/**
 * Checks framing for a frame of size w×h. Points are in raw (un-mirrored) frame pixels,
 * where the left of the image is the person's right side when they face the camera.
 */
export function checkFraming(p: Pt[] | null, w: number, h: number, view: View, need?: number[]): Framing {
  if (!p || w <= 0 || h <= 0) return { ok: false, hint: "I can't see you yet. Step in front of the camera" };

  const headIn = seen(p, HEAD, 2);
  const shouldersIn = seen(p, SHOULDERS, 2);
  if (!shouldersIn && !headIn && !(need && seen(p, need, need.length))) {
    return { ok: false, hint: "I can't see you yet. Step in front of the camera" };
  }
  if (view === 'full' && need?.length) return frameJoints(p, w, h, need);

  const vis = p.filter((q) => q.v >= VISIBLE);
  const minX = Math.min(...vis.map((q) => q.x));
  const maxX = Math.max(...vis.map((q) => q.x));
  const minY = Math.min(...vis.map((q) => q.y));
  const maxY = Math.max(...vis.map((q) => q.y));
  const edge = 0.03;

  // Cut off at the sides. Image left = the person's right, so they should step to their left.
  const cutLeft = minX < edge * w;
  const cutRight = maxX > (1 - edge) * w;
  if (cutLeft && !cutRight) return { ok: false, hint: 'Take a step to your left' };
  if (cutRight && !cutLeft) return { ok: false, hint: 'Take a step to your right' };

  if (!headIn) return { ok: false, hint: view === 'full' ? 'Step back, I need to see your head' : 'Tilt the phone up so I can see your head' };

  if (view === 'upper') {
    if (!shouldersIn) return { ok: false, hint: 'Move back a little so both shoulders are in view' };
    const height = maxY - minY;
    if (height > 0.95 * h || cutLeft || cutRight) return { ok: false, hint: 'Move back a little' };
    if (height < 0.2 * h) return { ok: false, hint: 'Come a bit closer' };
    return { ok: true, hint: "Perfect, you're in frame" };
  }

  // Full body: head to feet.
  if (!seen(p, HIPS) || !seen(p, KNEES)) return { ok: false, hint: 'Step back so I can see your whole body' };
  if (!seen(p, FEET)) return { ok: false, hint: "Step back or tilt the phone down, I can't see your feet" };
  const height = maxY - minY;
  if (cutLeft || cutRight || height > 0.96 * h) return { ok: false, hint: 'Step back a little' };
  // Lying down (push-up, plank) makes the body short and wide, so judge size by the longer side.
  const size = Math.max(height / h, (maxX - minX) / w);
  if (size < 0.4) return { ok: false, hint: 'Come a bit closer' };
  return { ok: true, hint: "Perfect, you're in frame" };
}

/** Friendly hint for the body parts that aren't visible yet. */
function missingHint(missing: number[]): string {
  const has = (ids: number[]) => ids.some((i) => missing.includes(i));
  if (has(FEET)) return "Step back or tilt the phone down, I can't see your feet";
  if (has(KNEES) || has(HIPS)) return 'Step back so I can see your legs';
  if (has([7, 8, 9, 10])) return 'Keep your arms in view';
  if (has(HEAD)) return 'Keep your head in view';
  return 'Step back so I can see your upper body';
}

/**
 * Full-body exercises only need the joints they actually track to be in view (a squat doesn't
 * need your head). Much easier to set up than "whole body head to toe".
 */
function frameJoints(p: Pt[], w: number, h: number, need: number[]): Framing {
  const pts = need.map((i) => p[i]).filter((q) => q.v >= VISIBLE);
  const edge = 0.02;
  if (pts.length) {
    const cutLeft = pts.some((q) => q.x < edge * w);
    const cutRight = pts.some((q) => q.x > (1 - edge) * w);
    if (cutLeft && !cutRight) return { ok: false, hint: 'Take a step to your left' };
    if (cutRight && !cutLeft) return { ok: false, hint: 'Take a step to your right' };
    if (cutLeft && cutRight) return { ok: false, hint: 'Step back a little' };
  }
  const missing = need.filter((i) => p[i].v < VISIBLE);
  if (missing.length) return { ok: false, hint: missingHint(missing) };
  const minX = Math.min(...pts.map((q) => q.x));
  const maxX = Math.max(...pts.map((q) => q.x));
  const minY = Math.min(...pts.map((q) => q.y));
  const maxY = Math.max(...pts.map((q) => q.y));
  if (maxY > (1 - edge) * h && minY < edge * h) return { ok: false, hint: 'Step back a little' };
  // Small is fine: the tracker zooms in on you (camera/crop.ts). Only very far away is a problem.
  const size = Math.max((maxY - minY) / h, (maxX - minX) / w);
  if (size < 0.18) return { ok: false, hint: 'Come a bit closer' };
  return { ok: true, hint: "Perfect, you're in frame" };
}
