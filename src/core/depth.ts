/**
 * Joint angles that work from any camera angle, not just side-on.
 *
 * A 2D keypoint angle only shows the real bend when the limb moves across the image. Facing the
 * camera, a squatting thigh points at the lens and looks short: the 2D knee angle stays near 180°
 * even at full depth. If we know a limb's true length L, its 2D length l tells us how far it
 * points toward or away from the camera: depth = √(L² − l²) (scaled orthographic projection,
 * Taylor 2000). Foreshortening only ever shortens a limb, so the longest length seen recently is
 * a good estimate of L. Pure TypeScript, unit tested.
 */
import { type Pt, angleAt, dist } from './landmarks';

export type Seg = 'thigh' | 'shank' | 'upper' | 'fore';

/** Joint pairs per limb segment, both body sides. */
const SEGS: Record<Seg, ReadonlyArray<readonly [number, number]>> = {
  thigh: [
    [11, 13],
    [12, 14],
  ],
  shank: [
    [13, 15],
    [14, 16],
  ],
  upper: [
    [5, 7],
    [6, 8],
  ],
  fore: [
    [7, 9],
    [8, 10],
  ],
};
const SEG_NAMES = Object.keys(SEGS) as Seg[];

/** Joint pair (either order) → segment. */
const PAIR_SEG = new Map<string, Seg>();
for (const seg of SEG_NAMES) {
  for (const [a, b] of SEGS[seg]) {
    PAIR_SEG.set(`${a}-${b}`, seg);
    PAIR_SEG.set(`${b}-${a}`, seg);
  }
}
export const segOf = (a: number, b: number): Seg | undefined => PAIR_SEG.get(`${a}-${b}`);

/** Keypoints must be at least this confident to measure a limb length. */
const MIN_CONF = 0.4;
/** The longest length is remembered over about BUCKETS × BUCKET_MS, so walking back adapts. */
const BUCKET_MS = 1000;
const BUCKETS = 6;

/** Rolling maximum of each limb's on-screen length (left and right sides pooled). */
export class SegmentLengths {
  private buckets: Record<Seg, number[]> = { thigh: [], shank: [], upper: [], fore: [] };
  private idx = 0;
  private t = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    for (const s of SEG_NAMES) this.buckets[s] = new Array(BUCKETS).fill(0);
    this.idx = 0;
    this.t = 0;
  }

  update(p: Pt[], dtMs: number): void {
    this.t += Math.max(0, dtMs);
    let steps = 0;
    while (this.t >= BUCKET_MS && steps < BUCKETS) {
      this.t -= BUCKET_MS;
      this.idx = (this.idx + 1) % BUCKETS;
      for (const s of SEG_NAMES) this.buckets[s][this.idx] = 0;
      steps++;
    }
    if (this.t >= BUCKET_MS) this.t = 0;
    for (const s of SEG_NAMES) {
      for (const [a, b] of SEGS[s]) {
        if (p[a].v < MIN_CONF || p[b].v < MIN_CONF) continue;
        const d = dist(p[a], p[b]);
        if (d > this.buckets[s][this.idx]) this.buckets[s][this.idx] = d;
      }
    }
  }

  /** Estimated true length of a segment in pixels, or 0 when not seen yet. */
  get(seg: Seg): number {
    return Math.max(...this.buckets[seg]);
  }

  /** Length of the segment joining two keypoints (0 when unknown). */
  of(a: number, b: number): number {
    const s = segOf(a, b);
    return s ? this.get(s) : 0;
  }
}

/**
 * Slack for tracking noise: a limb at 95% or more of its longest length counts as fully
 * across the image (no depth). Also keeps the estimate smooth instead of jumping.
 */
const SLACK = 0.95;

/** How far a segment points toward/away from the camera, from its 2D length l and true length L. */
export function depthOf(l: number, L: number): number {
  if (!(L > 0)) return 0;
  return Math.sqrt(Math.max(0, L * L - (l * l) / (SLACK * SLACK)));
}

const DEG = 180 / Math.PI;

/**
 * The angle at joint b between b→a and b→c in 3D, given the two segments' true lengths.
 * Assumes a hinge that bends with b out of line toward (or away from) the camera relative to both
 * ends, which is how knees bend in squats/lunges and elbows in push-ups/dips. Side-on, depth is ~0
 * and this equals the 2D angle; with unknown lengths it falls back to the 2D angle.
 */
export function angle3d(a: Pt, b: Pt, c: Pt, lenAB: number, lenCB: number): number {
  const ux = a.x - b.x;
  const uy = a.y - b.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  if (!(lenAB > 0) || !(lenCB > 0)) return angleAt(a, b, c);
  const uz = depthOf(Math.hypot(ux, uy), lenAB);
  const vz = depthOf(Math.hypot(vx, vy), lenCB);
  const nu = Math.hypot(ux, uy, uz);
  const nv = Math.hypot(vx, vy, vz);
  if (nu < 1e-6 || nv < 1e-6) return angleAt(a, b, c);
  const cos = (ux * vx + uy * vy + uz * vz) / (nu * nv);
  return Math.acos(Math.max(-1, Math.min(1, cos))) * DEG;
}

/** Joint angle at b using remembered limb lengths when available (see angle3d). */
export function jointAngle(p: Pt[], a: number, b: number, c: number, lens?: SegmentLengths): number {
  if (!lens) return angleAt(p[a], p[b], p[c]);
  return angle3d(p[a], p[b], p[c], lens.of(a, b), lens.of(c, b));
}
