/**
 * Animated "perfect form" demos for every exercise, made from a few key poses that are
 * smoothly blended. Output is a RepClip, so the existing SkeletonReplay plays it: no video
 * files, works offline, and matches the skeleton users see on camera. Pure TypeScript, tested.
 */
import type { ClipFrame, RepClip } from './engine';
import { KEYPOINT_COUNT } from './landmarks';

type XY = [number, number];
/** Named joints for one pose (coordinates in a ~400×400 box, y down). */
type Pose = {
  nose: XY;
  ear: XY;
  ear2?: XY;
  sh: XY;
  sh2?: XY;
  el: XY;
  el2?: XY;
  wr: XY;
  wr2?: XY;
  hip: XY;
  hip2?: XY;
  kn: XY;
  kn2?: XY;
  an: XY;
  an2?: XY;
};

/**
 * Builds 17 MoveNet points. Without the "2" joints the figure is side-on (far side mirrors the
 * near side, slightly offset); with them it's a front view with separate left/right joints.
 */
function toPoints(p: Pose): number[] {
  const side = !p.sh2;
  const off = (xy: XY): XY => [xy[0] - 4, xy[1] + 1];
  const far = (a: XY | undefined, b: XY): XY => a ?? (side ? off(b) : b);
  const eyeY = p.nose[1] - 6;
  const pts: XY[] = [
    p.nose,
    [p.nose[0] - 5, eyeY],
    [p.nose[0] + 5, eyeY],
    p.ear,
    far(p.ear2, p.ear),
    p.sh,
    far(p.sh2, p.sh),
    p.el,
    far(p.el2, p.el),
    p.wr,
    far(p.wr2, p.wr),
    p.hip,
    far(p.hip2, p.hip),
    p.kn,
    far(p.kn2, p.kn),
    p.an,
    far(p.an2, p.an),
  ];
  const flat: number[] = [];
  for (let i = 0; i < KEYPOINT_COUNT; i++) flat.push(pts[i][0], pts[i][1], 0.95);
  return flat;
}

// ---------------------------------------------------------------- key poses

const STAND: Pose = { nose: [205, 60], ear: [192, 62], sh: [190, 95], el: [192, 140], wr: [194, 182], hip: [188, 188], kn: [190, 268], an: [188, 348] };

const FRONT_STAND: Pose = {
  nose: [200, 62],
  ear: [186, 62],
  ear2: [214, 62],
  sh: [160, 105],
  sh2: [240, 105],
  el: [148, 155],
  el2: [252, 155],
  wr: [146, 205],
  wr2: [254, 205],
  hip: [172, 215],
  hip2: [228, 215],
  kn: [174, 295],
  kn2: [226, 295],
  an: [176, 372],
  an2: [224, 372],
};

const DEMOS: Record<string, { poses: Pose[]; hold?: boolean }> = {
  squat: {
    poses: [
      { ...STAND, el: [210, 110], wr: [238, 112] },
      { nose: [212, 140], ear: [199, 143], sh: [188, 170], el: [216, 178], wr: [246, 180], hip: [150, 252], kn: [208, 272], an: [190, 348] },
    ],
  },
  pushup: {
    poses: [
      { nose: [252, 238], ear: [240, 240], sh: [220, 250], el: [222, 290], wr: [224, 332], hip: [140, 262], kn: [100, 270], an: [60, 279] },
      { nose: [252, 290], ear: [240, 292], sh: [220, 300], el: [194, 318], wr: [224, 332], hip: [140, 306], kn: [100, 313], an: [60, 320] },
    ],
  },
  lunge: {
    poses: [
      { ...STAND, kn2: [192, 268], an2: [190, 348] },
      { nose: [202, 106], ear: [189, 109], sh: [190, 140], el: [192, 186], wr: [194, 228], hip: [188, 232], kn: [236, 272], an: [236, 348], hip2: [186, 233], kn2: [150, 322], an2: [112, 348], sh2: [186, 141], el2: [188, 187], wr2: [190, 229], ear2: [185, 110] },
    ],
  },
  curl: {
    poses: [STAND, { ...STAND, wr: [214, 104] }],
  },
  press: {
    poses: [
      { ...FRONT_STAND, el: [132, 142], el2: [268, 142], wr: [138, 98], wr2: [262, 98] },
      { ...FRONT_STAND, el: [150, 58], el2: [250, 58], wr: [156, 14], wr2: [244, 14] },
    ],
  },
  jack: {
    poses: [
      { ...FRONT_STAND, an: [188, 372], an2: [212, 372], kn: [182, 295], kn2: [218, 295] },
      { ...FRONT_STAND, el: [128, 66], el2: [272, 66], wr: [150, 18], wr2: [250, 18], kn: [150, 296], kn2: [250, 296], an: [126, 372], an2: [274, 372] },
    ],
  },
  plank: {
    hold: true,
    poses: [
      { nose: [252, 262], ear: [240, 264], sh: [220, 272], el: [222, 322], wr: [262, 322], hip: [140, 282], kn: [100, 291], an: [60, 300] },
      { nose: [252, 261], ear: [240, 263], sh: [220, 271], el: [222, 322], wr: [262, 322], hip: [140, 280], kn: [100, 290], an: [60, 300] },
    ],
  },
  posture: {
    // From a slouch to sitting tall, so the demo shows the correction itself.
    poses: [
      { nose: [228, 92], ear: [215, 88], sh: [200, 118], el: [212, 160], wr: [244, 170], hip: [182, 206], kn: [250, 206], an: [250, 286] },
      { nose: [205, 60], ear: [192, 62], sh: [190, 100], el: [200, 146], wr: [236, 160], hip: [188, 204], kn: [250, 204], an: [250, 284] },
    ],
  },
  chintuck: {
    poses: [
      { nose: [228, 76], ear: [214, 72], sh: [190, 112], el: [192, 160], wr: [196, 205], hip: [188, 222], kn: [250, 222], an: [250, 300] },
      { nose: [206, 76], ear: [192, 72], sh: [190, 112], el: [192, 160], wr: [196, 205], hip: [188, 222], kn: [250, 222], an: [250, 300] },
    ],
  },
  yraise: {
    poses: [
      { ...FRONT_STAND, el: [126, 114], el2: [274, 114], wr: [130, 78], wr2: [270, 78] },
      { ...FRONT_STAND, el: [138, 58], el2: [262, 58], wr: [112, 16], wr2: [288, 16] },
    ],
  },
};

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function lerp(a: number[], b: number[], t: number): number[] {
  return a.map((v, i) => (i % 3 === 2 ? v : v + (b[i] - v) * t));
}

/** Frames per transition and how long to pause on each key pose. */
const STEPS = 14;
const PAUSE = 5;

/** A looping "perfect form" clip for an exercise, or null if it has no demo. */
export function demoClip(exerciseId: string): RepClip | null {
  const d = DEMOS[exerciseId];
  if (!d) return null;
  const keys = d.poses.map(toPoints);
  const frames: ClipFrame[] = [];
  const steps = d.hold ? 24 : STEPS;
  for (let k = 0; k < keys.length; k++) {
    const a = keys[k];
    const b = keys[(k + 1) % keys.length];
    for (let i = 0; i < PAUSE; i++) frames.push({ pts: a, hl: [] });
    for (let i = 1; i <= steps; i++) frames.push({ pts: lerp(a, b, ease(i / steps)), hl: [] });
  }
  return { score: 100, faults: [], frames };
}

export const hasDemo = (exerciseId: string) => exerciseId in DEMOS;
