/**
 * Smart camera setup: is the person in frame, and facing the right way for this exercise?
 * Camera angle matters more than the app: a 2026 JMIR mHealth study measured squat detection
 * from 0% (poor side angle) to 95.5% (diagonal). Pure TypeScript, unit tested in Node.
 */
import type { Exercise, Facing } from './exercises';
import { type Framing, checkFraming } from './framing';
import { LEFT, type Pt, RIGHT, VISIBLE, dist, mid, visAvg } from './landmarks';

/** What the camera sees: front = facing it, side = side-on, angled = in between (a diagonal). */
export type Seen = 'front' | 'angled' | 'side' | 'unknown';

/**
 * Shoulder width relative to torso length: wide when facing the camera, narrow side-on.
 * Without visible hips (desk/upper-body), the torso is estimated from nose → shoulders.
 */
export function detectFacing(p: Pt[]): Seen {
  if (p[5].v < VISIBLE || p[6].v < VISIBLE) return 'unknown';
  const sw = dist(p[5], p[6]);
  const shoulders = mid(p[5], p[6]);
  let torso: number;
  if (p[11].v >= VISIBLE && p[12].v >= VISIBLE) torso = dist(shoulders, mid(p[11], p[12]));
  else if (p[0].v >= VISIBLE) torso = 2.4 * dist(p[0], shoulders);
  else return 'unknown';
  if (torso <= 0) return 'unknown';
  const r = sw / torso;
  if (r > 0.5) return 'front';
  if (r < 0.28) return 'side';
  return 'angled';
}

export type Setup = Framing & { seen: Seen };

/** Framing first (step back / move left…), then the facing check for this exercise. */
export function setupCheck(p: Pt[] | null, w: number, h: number, exercise: Pick<Exercise, 'view' | 'facing'>): Setup {
  const framing = checkFraming(p, w, h, exercise.view ?? 'full');
  const seen = p ? detectFacing(p) : 'unknown';
  if (!framing.ok) return { ...framing, seen };
  const want: Facing = exercise.facing ?? 'any';
  if (want === 'side' && seen === 'front') return { ok: false, hint: 'Turn sideways so I can see your side', seen };
  if (want === 'front' && seen === 'side') return { ok: false, hint: 'Turn to face the camera', seen };
  if (want === 'side' && seen === 'side') return { ok: true, hint: 'Perfect! A slight turn toward me is even better', seen };
  return { ok: true, hint: "Perfect, you're in frame", seen };
}

/**
 * 0..1 tracking confidence for the joints an exercise needs (MoveNet's own scores).
 * For side-dependent exercises the better-visible side counts.
 */
export function trackingQuality(p: Pt[] | null, keyJoints: Exercise['keyJoints']): number {
  if (!p) return 0;
  const of = (ids: number[]) => {
    // Average confidence, scaled down by the weakest joint: if one key joint (say the knee)
    // is barely seen, form can't be judged even when the rest of the body is clear.
    const avg = visAvg(p, ids);
    const weakest = Math.min(...ids.map((i) => p[i].v));
    const clamp = (x: number) => Math.max(0, Math.min(1, x));
    return clamp((avg - 0.25) / 0.45) * clamp((weakest - 0.15) / 0.3);
  };
  if (!keyJoints) return of([5, 6, 11, 12]);
  if (typeof keyJoints === 'function') return Math.max(of(keyJoints(LEFT)), of(keyJoints(RIGHT)));
  return of(keyJoints);
}

/** Below this, form isn't judged (reps still count): no false corrections when Pip can't see well. */
export const MIN_QUALITY = 0.45;

/** A friendly reason when tracking is poor, naming the body part Pip can't see. */
export function lowQualityHint(p: Pt[] | null): string {
  if (!p) return "I can't see you. Step into the frame";
  const legs = visAvg(p, [13, 14, 15, 16]);
  const arms = visAvg(p, [7, 8, 9, 10]);
  const torso = visAvg(p, [5, 6, 11, 12]);
  const worst = Math.min(legs, arms, torso);
  const part = worst === legs ? 'your legs' : worst === arms ? 'your arms' : 'your body';
  return `I can't see ${part} clearly. More light, or step back a little?`;
}
