/**
 * 20-second Posture Scan: one still capture facing the camera and one side-on, turned into a
 * 0–100 Posture Score with per-metric ratings, a matching fix routine and before/after
 * comparison. Pure TypeScript, unit tested in Node.
 *
 * Screening only, not a medical assessment: thresholds are practical coaching ranges.
 */
import { KEYPOINT_COUNT, LEFT, type Pt, RIGHT, VISIBLE, tiltFromHorizontal, tiltFromVertical } from './landmarks';
import { detectFacing } from './setup';

export type Rating = 'good' | 'fair' | 'poor';
export type MetricId = 'shoulderTilt' | 'headTilt' | 'hipTilt' | 'forwardHead' | 'slouch';

export type Metric = { id: MetricId; value: number; rating: Rating; score: number };

/** Label, what it means, and good/poor limits in degrees for each metric. */
export const METRICS: Record<MetricId, { label: string; what: string; good: number; poor: number; weight: number; view: 'front' | 'side' }> = {
  forwardHead: { label: 'Forward head', what: 'How far your ear sits in front of your shoulder', good: 15, poor: 30, weight: 2, view: 'side' },
  slouch: { label: 'Slouch', what: 'How far your upper body leans from upright', good: 8, poor: 20, weight: 1.5, view: 'side' },
  shoulderTilt: { label: 'Shoulder level', what: 'Height difference between your shoulders', good: 2.5, poor: 7, weight: 1, view: 'front' },
  headTilt: { label: 'Head tilt', what: 'Whether your head leans to one side', good: 3, poor: 9, weight: 1, view: 'front' },
  hipTilt: { label: 'Hip level', what: 'Height difference between your hips', good: 2.5, poor: 7, weight: 1, view: 'front' },
};

/** Mean position of each keypoint over the captured frames (a steadier read than one frame). */
export function averagePose(frames: Pt[][]): Pt[] | null {
  if (!frames.length) return null;
  const out: Pt[] = [];
  for (let i = 0; i < KEYPOINT_COUNT; i++) {
    const seen = frames.map((f) => f[i]).filter((q) => q.v >= VISIBLE);
    if (seen.length < frames.length / 2) {
      out.push({ x: 0, y: 0, v: 0 });
      continue;
    }
    out.push({
      x: seen.reduce((a, q) => a + q.x, 0) / seen.length,
      y: seen.reduce((a, q) => a + q.y, 0) / seen.length,
      v: seen.reduce((a, q) => a + q.v, 0) / seen.length,
    });
  }
  return out;
}

function rate(id: MetricId, value: number): Metric {
  const m = METRICS[id];
  const v = Math.abs(value);
  const rating: Rating = v <= m.good ? 'good' : v <= m.poor ? 'fair' : 'poor';
  // 100 at the good limit, 60 at the poor limit, bottoming out at 20.
  const score = v <= m.good ? 100 : Math.max(20, Math.round(100 - ((v - m.good) / (m.poor - m.good)) * 40));
  return { id, value: Math.round(v * 10) / 10, rating, score };
}

const seen = (p: Pt[], ids: number[]) => ids.every((i) => p[i].v >= VISIBLE);

export function measureFront(p: Pt[]): Metric[] {
  const out: Metric[] = [];
  if (seen(p, [5, 6])) out.push(rate('shoulderTilt', tiltFromHorizontal(p[5], p[6])));
  if (seen(p, [1, 2])) out.push(rate('headTilt', tiltFromHorizontal(p[1], p[2])));
  else if (seen(p, [3, 4])) out.push(rate('headTilt', tiltFromHorizontal(p[3], p[4])));
  if (seen(p, [11, 12])) out.push(rate('hipTilt', tiltFromHorizontal(p[11], p[12])));
  return out;
}

export function measureSide(p: Pt[]): Metric[] {
  const s = p[LEFT.ear].v + p[LEFT.sh].v >= p[RIGHT.ear].v + p[RIGHT.sh].v ? LEFT : RIGHT;
  const out: Metric[] = [];
  if (seen(p, [s.ear, s.sh])) out.push(rate('forwardHead', tiltFromVertical(p[s.sh], p[s.ear])));
  if (seen(p, [s.sh, s.hip])) out.push(rate('slouch', tiltFromVertical(p[s.hip], p[s.sh])));
  return out;
}

export type ScanResult = { score: number; metrics: Metric[]; fix: 'head' | 'slouch' | 'tilt' | 'general' };

/** Weighted Posture Score and the fix routine for the weakest area. */
export function scoreScan(front: Pt[] | null, side: Pt[] | null): ScanResult {
  const metrics = [...(front ? measureFront(front) : []), ...(side ? measureSide(side) : [])];
  const totalW = metrics.reduce((a, m) => a + METRICS[m.id].weight, 0);
  const score = totalW ? Math.round(metrics.reduce((a, m) => a + m.score * METRICS[m.id].weight, 0) / totalW) : 0;
  return { score, metrics, fix: fixFor(metrics) };
}

/** The fix routine for the weakest area (weighted), or a general reset when all is good. */
export function fixFor(metrics: Metric[]): ScanResult['fix'] {
  const worst = [...metrics].sort((a, b) => a.score * METRICS[a.id].weight - b.score * METRICS[b.id].weight)[0];
  if (!worst || worst.rating === 'good') return 'general';
  return worst.id === 'forwardHead' ? 'head' : worst.id === 'slouch' ? 'slouch' : 'tilt';
}

/** One saved scan (keypoints kept so the result can be redrawn; no photo is ever stored). */
export type ScanRecord = {
  id: string;
  date: string;
  score: number;
  metrics: Metric[];
  front: number[] | null;
  side: number[] | null;
};

export const flatten = (p: Pt[] | null): number[] | null =>
  p ? p.flatMap((q) => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round(q.v * 100) / 100]) : null;

/** Score change and per-metric change vs an earlier scan (negative degrees = better). */
export function compareScans(prev: ScanRecord, cur: ScanRecord) {
  return {
    score: cur.score - prev.score,
    metrics: cur.metrics.map((m) => {
      const before = prev.metrics.find((x) => x.id === m.id);
      return { id: m.id, delta: before ? Math.round((m.value - before.value) * 10) / 10 : null };
    }),
  };
}

export const ratingLabel: Record<Rating, string> = { good: 'Good', fair: 'Fair', poor: 'Needs work' };

// ---------------------------------------------------------------- guided capture

export type ScanPhase = 'front' | 'side';

/**
 * What to tell the person before capturing a view. Side-on, the far shoulder is usually hidden,
 * so the side view only needs the near ear and shoulder (hips are a bonus for the slouch reading).
 */
export function scanSetup(p: Pt[] | null, phase: ScanPhase): { ok: boolean; hint: string } {
  if (!p) return { ok: false, hint: 'Step in front of the camera' };
  if (phase === 'front') {
    if (!seen(p, [5, 6])) return { ok: false, hint: 'Move back so both shoulders are in view' };
    if (detectFacing(p) === 'side') return { ok: false, hint: 'Turn to face the camera' };
    if (!seen(p, [1, 2]) && !seen(p, [3, 4])) return { ok: false, hint: 'Make sure your face is in view' };
    return { ok: true, hint: 'Perfect! Hold still…' };
  }
  const s = p[LEFT.ear].v + p[LEFT.sh].v >= p[RIGHT.ear].v + p[RIGHT.sh].v ? LEFT : RIGHT;
  if (!seen(p, [s.ear, s.sh])) return { ok: false, hint: 'Turn sideways with your ear and shoulder in view' };
  if (detectFacing(p) === 'front') return { ok: false, hint: 'Turn sideways, side-on to the camera' };
  return { ok: true, hint: seen(p, [s.hip]) ? 'Perfect! Hold still…' : 'Good! Hold still (hips in view is even better)' };
}
