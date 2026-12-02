/**
 * Keypoint smoothing for the live skeleton. Pure TypeScript, unit tested.
 *
 * One Euro filter (Casiez et al., CHI 2012), the standard for pose tracking: heavy smoothing
 * when a joint is still (no jitter) and almost none when it moves fast (no lag). Unlike a
 * fixed blend it uses the real time between frames, so it behaves the same at 15 or 30 fps.
 */
import type { Pt } from './landmarks';

const alpha = (cutoffHz: number, dtSec: number) => 1 / (1 + 1 / (2 * Math.PI * cutoffHz * dtSec));

export class OneEuro {
  private x: number | null = null;
  private dx = 0;
  constructor(
    private readonly minCutoff = 1.5,
    private readonly beta = 3,
    private readonly dCutoff = 1,
  ) {}

  /** `scale` turns speed into body units (shoulder-widths per second) so distance doesn't matter. */
  filter(v: number, dtSec: number, scale = 1): number {
    if (this.x === null || dtSec <= 0) {
      this.x = v;
      return v;
    }
    const d = (v - this.x) / dtSec;
    this.dx += alpha(this.dCutoff, dtSec) * (d - this.dx);
    const cutoff = this.minCutoff + this.beta * (Math.abs(this.dx) / scale);
    this.x += alpha(cutoff, dtSec) * (v - this.x);
    return this.x;
  }

  reset(v?: number): void {
    this.x = v ?? null;
    this.dx = 0;
  }
}

/** Below this the model is guessing; above HOLD_FROM a joint was solidly seen. */
const DROP = 0.2;
const HOLD_FROM = 0.3;
/** Frames a briefly-lost joint keeps its last good spot (its confidence fades meanwhile). */
const HOLD_FRAMES = 4;

/**
 * Smooths all 17 keypoints. When a joint that was clearly seen suddenly drops to a guess (a
 * hand passes the body, a foot leaves the frame for a moment) it stays where it was for a few
 * frames with fading confidence instead of jumping somewhere random.
 */
export class PoseSmoother {
  private fx: OneEuro[] = [];
  private fy: OneEuro[] = [];
  private last: Pt[] | null = null;
  private held: number[] = [];

  reset(): void {
    this.last = null;
  }

  smooth(raw: Pt[], dtMs: number): Pt[] {
    const dt = Math.max(1, dtMs) / 1000;
    if (!this.last || this.last.length !== raw.length) {
      this.fx = raw.map(() => new OneEuro(1.5, 3));
      this.fy = raw.map(() => new OneEuro(1.5, 3));
      raw.forEach((q, i) => {
        this.fx[i].reset(q.x);
        this.fy[i].reset(q.y);
      });
      this.held = raw.map(() => 0);
      return (this.last = raw.map((q) => ({ ...q })));
    }
    const prev = this.last;
    // Speed is measured in shoulder-widths so it works at any distance from the camera.
    const scale = Math.max(Math.hypot(raw[5].x - raw[6].x, raw[5].y - raw[6].y), 40);
    const out = raw.map((q, i) => {
      const o = prev[i];
      if (q.v < DROP && o.v >= HOLD_FROM && this.held[i] < HOLD_FRAMES) {
        this.held[i]++;
        return { x: o.x, y: o.y, v: Math.max(q.v, o.v * 0.8) };
      }
      this.held[i] = 0;
      if (o.v < 0.1 || q.v < DROP) {
        // Re-appearing (or still lost): start fresh here rather than dragging from a stale spot.
        this.fx[i].reset(q.x);
        this.fy[i].reset(q.y);
        return { ...q };
      }
      return { x: this.fx[i].filter(q.x, dt, scale), y: this.fy[i].filter(q.y, dt, scale), v: q.v };
    });
    return (this.last = out);
  }
}
