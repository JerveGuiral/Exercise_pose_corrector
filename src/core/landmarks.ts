/** A body keypoint in upright frame pixels, with a confidence score 0..1. */
export type Pt = { x: number; y: number; v: number };

/** MoveNet / COCO keypoint indices (17 points). */
export const KP = {
  nose: 0,
  leftEye: 1,
  rightEye: 2,
  leftEar: 3,
  rightEar: 4,
  leftShoulder: 5,
  rightShoulder: 6,
  leftElbow: 7,
  rightElbow: 8,
  leftWrist: 9,
  rightWrist: 10,
  leftHip: 11,
  rightHip: 12,
  leftKnee: 13,
  rightKnee: 14,
  leftAnkle: 15,
  rightAnkle: 16,
} as const;

export const KEYPOINT_COUNT = 17;

/** MoveNet confidence above which a keypoint is treated as visible. */
export const VISIBLE = 0.3;

export type Side = { sh: number; el: number; wr: number; hip: number; kn: number; an: number; ear: number };

export const LEFT: Side = { sh: 5, el: 7, wr: 9, hip: 11, kn: 13, an: 15, ear: 3 };
export const RIGHT: Side = { sh: 6, el: 8, wr: 10, hip: 12, kn: 14, an: 16, ear: 4 };

/** Bones drawn on the overlay. */
export const BONES: ReadonlyArray<readonly [number, number]> = [
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10], [5, 11], [6, 12], [11, 12],
  [11, 13], [13, 15], [12, 14], [14, 16],
];
export const NECK_BONES: ReadonlyArray<readonly [number, number]> = [
  [3, 5],
  [4, 6],
];

const DEG = 180 / Math.PI;

/** Angle ABC at vertex b, in degrees (0..180). */
export function angleAt(a: Pt, b: Pt, c: Pt): number {
  const r = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  const d = Math.abs(r * DEG);
  return d > 180 ? 360 - d : d;
}

/** How far segment a→b tilts away from vertical, in degrees (0 = upright). */
export const tiltFromVertical = (a: Pt, b: Pt): number =>
  Math.atan2(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * DEG;

/** How far segment a→b tilts away from horizontal, in degrees. */
export const tiltFromHorizontal = (a: Pt, b: Pt): number =>
  Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x)) * DEG;

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) });

export const clamp01 = (v: number): number => (Number.isNaN(v) ? 0 : Math.max(0, Math.min(1, v)));

export const visAvg = (p: Pt[], ids: number[]): number => ids.reduce((s, i) => s + p[i].v, 0) / ids.length;

export const allVisible = (p: Pt[], ids: number[], t = VISIBLE): boolean => ids.every((i) => p[i].v > t);

/** The body side the camera sees best, judged by the given joints. */
export function pickSide(p: Pt[], joints: (s: Side) => number[]): { side: Side; vis: number } {
  const l = visAvg(p, joints(LEFT));
  const r = visAvg(p, joints(RIGHT));
  return l >= r ? { side: LEFT, vis: l } : { side: RIGHT, vis: r };
}

/** Positive when the hips sag below the shoulder–ankle line, negative when piked. */
export function hipOffLine(p: Pt[], s: Side): number {
  const sh = p[s.sh], hip = p[s.hip], an = p[s.an];
  const dx = an.x - sh.x;
  const t = (hip.x - sh.x) / (Math.abs(dx) < 1e-6 ? 1e-6 : dx);
  return hip.y - (sh.y + t * (an.y - sh.y));
}

/**
 * Converts MoveNet's flat output ([y, x, score] × 17, normalized 0..1)
 * into points in upright frame pixels. Returns null when no person is found.
 */
export function decodeMoveNet(raw: ArrayLike<number>, frameW: number, frameH: number): Pt[] | null {
  if (raw.length < KEYPOINT_COUNT * 3) return null;
  const pts: Pt[] = [];
  for (let i = 0; i < KEYPOINT_COUNT; i++) {
    pts.push({ x: raw[i * 3 + 1] * frameW, y: raw[i * 3] * frameH, v: raw[i * 3 + 2] });
  }
  const torso = visAvg(pts, [5, 6, 11, 12]);
  const upper = visAvg(pts, [0, 5, 6]);
  return Math.max(torso, upper) < 0.2 ? null : pts;
}
