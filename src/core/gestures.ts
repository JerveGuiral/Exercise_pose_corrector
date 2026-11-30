/**
 * Hands-free control from body keypoints, so nobody has to walk back to the phone.
 * - Raise both hands above your head for ~1 s → start / pause / resume.
 * - Stand still in position for ~2.5 s → auto-start the countdown.
 * Pure TypeScript, unit tested in Node.
 */
import { KP, type Pt, VISIBLE, dist } from './landmarks';

export const HANDS_UP_MS = 900;
/** Longer hold to PAUSE mid-set, so stretching or fixing your hair doesn't stop the session. */
export const HANDS_UP_PAUSE_MS = 1500;
export const STILL_MS = 2500;
const COOLDOWN_MS = 2500;
/** Average keypoint movement per frame, in shoulder-widths, below which the body counts as still. */
const STILL_THRESHOLD = 0.035;

/** Both wrists clearly above the head (or above the shoulders when the head is hidden). */
export function handsUp(p: Pt[]): boolean {
  const lw = p[KP.leftWrist], rw = p[KP.rightWrist], ls = p[KP.leftShoulder], rs = p[KP.rightShoulder];
  if (lw.v < VISIBLE || rw.v < VISIBLE || ls.v < VISIBLE || rs.v < VISIBLE) return false;
  const sw = Math.max(dist(ls, rs), 1);
  const nose = p[KP.nose];
  const top = nose.v >= VISIBLE ? nose.y : Math.min(ls.y, rs.y) - 0.6 * sw;
  const margin = 0.15 * sw;
  return lw.y < top - margin && rw.y < top - margin;
}

/** Fires once after the hands-up pose is held, then waits for the hands to come down. */
export class HandsUpDetector {
  private heldMs = 0;
  private cooldownMs = 0;
  private needRelease = false;
  private holdMs = HANDS_UP_MS;

  /** 0..1 progress of the current hold, for a UI ring. */
  get progress(): number {
    return Math.min(1, this.heldMs / this.holdMs);
  }

  reset(): void {
    this.heldMs = 0;
    this.cooldownMs = 0;
    this.needRelease = false;
  }

  /** Feed a frame; returns true on the frame the gesture completes. `holdMs` = how long to hold. */
  update(p: Pt[] | null, dtMs: number, holdMs: number = HANDS_UP_MS): boolean {
    this.holdMs = holdMs;
    this.cooldownMs = Math.max(0, this.cooldownMs - dtMs);
    const up = p != null && handsUp(p);
    if (!up) {
      this.heldMs = 0;
      this.needRelease = false;
      return false;
    }
    if (this.needRelease || this.cooldownMs > 0) return false;
    this.heldMs += dtMs;
    if (this.heldMs >= this.holdMs) {
      this.heldMs = 0;
      this.needRelease = true;
      this.cooldownMs = COOLDOWN_MS;
      return true;
    }
    return false;
  }
}

/** Fires once when the person has been in position and still for a moment. */
export class StillnessDetector {
  private prev: Pt[] | null = null;
  private stillMs = 0;
  private fired = false;

  get progress(): number {
    return Math.min(1, this.stillMs / STILL_MS);
  }

  reset(): void {
    this.prev = null;
    this.stillMs = 0;
    this.fired = false;
  }

  /** `positioned` is true when the exercise can judge this frame (no "step back" style message). */
  update(p: Pt[] | null, positioned: boolean, dtMs: number): boolean {
    if (!p || !positioned) {
      this.prev = p;
      this.stillMs = 0;
      return false;
    }
    const moved = this.prev ? motion(this.prev, p) : Infinity;
    this.prev = p;
    if (moved > STILL_THRESHOLD) {
      this.stillMs = 0;
      return false;
    }
    this.stillMs += dtMs;
    if (!this.fired && this.stillMs >= STILL_MS) {
      this.fired = true;
      return true;
    }
    return false;
  }
}

/** Mean movement of points visible in both frames, in shoulder-widths. */
export function motion(a: Pt[], b: Pt[]): number {
  const sw = Math.max(dist(b[KP.leftShoulder], b[KP.rightShoulder]), dist(b[KP.leftShoulder], b[KP.leftHip]) * 0.5, 1);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    if (a[i].v < VISIBLE || b[i].v < VISIBLE) continue;
    sum += dist(a[i], b[i]);
    n++;
  }
  return n ? sum / n / sw : Infinity;
}
