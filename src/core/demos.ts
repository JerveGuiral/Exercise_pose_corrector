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
      { nose: [202, 142], ear: [189, 145], sh: [190, 176], el: [192, 222], wr: [194, 264], hip: [188, 268], kn: [236, 272], an: [236, 348], hip2: [186, 269], kn2: [150, 340], an2: [112, 348], sh2: [186, 177], el2: [188, 223], wr2: [190, 265], ear2: [185, 146] },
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
  kneepushup: {
    poses: [
      { nose: [252, 238], ear: [240, 240], sh: [220, 250], el: [222, 290], wr: [224, 332], hip: [150, 292], kn: [100, 322], an: [62, 300] },
      { nose: [252, 290], ear: [240, 292], sh: [220, 300], el: [194, 318], wr: [224, 332], hip: [150, 313], kn: [100, 322], an: [62, 300] },
    ],
  },
  sumosquat: {
    poses: [
      { ...FRONT_STAND, el: [150, 150], el2: [250, 150], wr: [190, 140], wr2: [210, 140], kn: [150, 295], kn2: [250, 295], an: [130, 372], an2: [270, 372] },
      {
        ...FRONT_STAND,
        nose: [200, 117], ear: [186, 117], ear2: [214, 117],
        sh: [160, 160], sh2: [240, 160], el: [150, 205], el2: [250, 205], wr: [190, 195], wr2: [210, 195],
        hip: [172, 270], hip2: [228, 270], kn: [112, 298], kn2: [288, 298], an: [130, 372], an2: [270, 372],
      },
    ],
  },
  bridge: {
    poses: [
      { nose: [70, 314], ear: [82, 322], sh: [110, 330], el: [150, 336], wr: [190, 336], hip: [210, 330], kn: [270, 270], an: [300, 330] },
      { nose: [70, 314], ear: [82, 322], sh: [110, 330], el: [150, 336], wr: [190, 336], hip: [205, 290], kn: [272, 262], an: [300, 330] },
    ],
  },
  dip: {
    poses: [
      { nose: [160, 100], ear: [147, 102], sh: [140, 140], el: [135, 180], wr: [130, 220], hip: [150, 240], kn: [240, 250], an: [250, 340] },
      { nose: [160, 135], ear: [147, 137], sh: [140, 175], el: [103, 190], wr: [130, 220], hip: [150, 275], kn: [240, 262], an: [250, 340] },
    ],
  },
  sidelunge: {
    poses: [
      { ...FRONT_STAND, el: [150, 150], el2: [250, 150], wr: [190, 165], wr2: [210, 165], kn: [150, 295], kn2: [250, 295], an: [130, 372], an2: [270, 372] },
      {
        nose: [168, 107], ear: [154, 107], ear2: [182, 107],
        sh: [128, 150], sh2: [208, 150], el: [130, 200], el2: [206, 200], wr: [160, 212], wr2: [176, 212],
        hip: [140, 260], hip2: [196, 260], kn: [95, 312], kn2: [233, 316], an: [130, 372], an2: [270, 372],
      },
      { ...FRONT_STAND, el: [150, 150], el2: [250, 150], wr: [190, 165], wr2: [210, 165], kn: [150, 295], kn2: [250, 295], an: [130, 372], an2: [270, 372] },
      {
        nose: [232, 107], ear: [218, 107], ear2: [246, 107],
        sh: [192, 150], sh2: [272, 150], el: [194, 200], el2: [270, 200], wr: [224, 212], wr2: [240, 212],
        hip: [204, 260], hip2: [260, 260], kn: [167, 316], kn2: [305, 312], an: [130, 372], an2: [270, 372],
      },
    ],
  },
  wallsit: {
    hold: true,
    poses: [
      { nose: [165, 108], ear: [152, 110], sh: [150, 150], el: [160, 196], wr: [196, 214], hip: [150, 240], kn: [240, 240], an: [240, 330] },
      { nose: [165, 107], ear: [152, 109], sh: [150, 149], el: [160, 195], wr: [196, 213], hip: [150, 240], kn: [240, 240], an: [240, 330] },
    ],
  },
  highknees: {
    poses: [
      { ...FRONT_STAND, el: [140, 150], el2: [260, 150], wr: [158, 128], wr2: [242, 128] },
      { ...FRONT_STAND, el: [140, 150], el2: [260, 150], wr: [160, 110], wr2: [246, 170], kn: [178, 225], an: [182, 292] },
      { ...FRONT_STAND, el: [140, 150], el2: [260, 150], wr: [158, 128], wr2: [242, 128] },
      { ...FRONT_STAND, el: [140, 150], el2: [260, 150], wr: [154, 170], wr2: [240, 110], kn2: [222, 225], an2: [218, 292] },
    ],
  },
  climber: {
    poses: [
      { nose: [252, 238], ear: [240, 240], sh: [220, 250], el: [222, 290], wr: [224, 332], hip: [140, 262], kn: [100, 270], an: [60, 279], kn2: [96, 271], an2: [56, 280] },
      { nose: [252, 238], ear: [240, 240], sh: [220, 250], el: [222, 290], wr: [224, 332], hip: [140, 262], kn: [180, 295], an: [150, 322], kn2: [96, 271], an2: [56, 280] },
      { nose: [252, 238], ear: [240, 240], sh: [220, 250], el: [222, 290], wr: [224, 332], hip: [140, 262], kn: [100, 270], an: [60, 279], kn2: [96, 271], an2: [56, 280] },
      { nose: [252, 238], ear: [240, 240], sh: [220, 250], el: [222, 290], wr: [224, 332], hip: [140, 262], kn: [100, 270], an: [60, 279], kn2: [176, 296], an2: [146, 323] },
    ],
  },
  sideplank: {
    hold: true,
    poses: [
      {
        nose: [282, 200], ear: [272, 198], ear2: [268, 190],
        sh: [250, 235], sh2: [244, 207], el: [256, 330], el2: [248, 160], wr: [300, 330], wr2: [252, 112],
        hip: [155, 280], hip2: [152, 256], kn: [108, 302], kn2: [106, 278], an: [60, 325], an2: [60, 301],
      },
      {
        nose: [282, 199], ear: [272, 197], ear2: [268, 189],
        sh: [250, 234], sh2: [244, 206], el: [256, 330], el2: [248, 159], wr: [300, 330], wr2: [252, 111],
        hip: [155, 279], hip2: [152, 255], kn: [108, 302], kn2: [106, 278], an: [60, 325], an2: [60, 301],
      },
    ],
  },
  neckstretch: {
    hold: true,
    poses: [
      { ...FRONT_STAND, nose: [200, 62], ear: [186, 62], ear2: [214, 62] },
      { ...FRONT_STAND, nose: [194, 66], ear: [186, 76], ear2: [208, 52] },
    ],
  },
  shrug: {
    poses: [
      { ...FRONT_STAND },
      { ...FRONT_STAND, sh: [160, 82], sh2: [240, 82], el: [148, 132], el2: [252, 132], wr: [146, 182], wr2: [254, 182] },
    ],
  },
  sidebend: {
    poses: [
      { ...FRONT_STAND },
      { ...FRONT_STAND, nose: [162, 62], ear: [150, 66], ear2: [175, 58], sh: [122, 115], sh2: [198, 95], el: [115, 165], el2: [190, 50], wr: [120, 210], wr2: [150, 20] },
      { ...FRONT_STAND },
      { ...FRONT_STAND, nose: [238, 62], ear: [225, 58], ear2: [250, 66], sh: [202, 95], sh2: [278, 115], el: [210, 50], el2: [285, 165], wr: [250, 20], wr2: [280, 210] },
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
