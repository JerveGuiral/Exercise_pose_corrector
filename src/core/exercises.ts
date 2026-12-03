import {
  KP,
  LEFT,
  RIGHT,
  type Pt,
  type Side,
  allVisible,
  angleAt,
  clamp01,
  dist,
  hipOffLine,
  mid,
  pickSide,
  tiltFromHorizontal,
  tiltFromVertical,
} from './landmarks';
import { type SegmentLengths, jointAngle } from './depth';
import type { Seen } from './setup';

export type ExerciseKind = 'reps' | 'hold' | 'monitor';
/** side = side-on (a slight diagonal is best), front = facing the camera, any = either works. */
export type Facing = 'side' | 'front' | 'any';

/** A form problem seen in the current frame. */
export type Fault = { id: string; msg: string; joints: number[] };

/** An angle to draw next to a joint. */
export type AngleLabel = { joint: number; value: number; tag?: string };

/** What an exercise sees in one frame. */
export type Reading = {
  /** Set when the person isn't positioned so the exercise can be judged. */
  need?: string;
  metric: number;
  faults: Fault[];
  labels: AngleLabel[];
  downCue?: string;
  upCue?: string;
};

/** State shared across frames (posture calibration). */
export type ReadContext = {
  postureBaseline?: number;
  lastFrontRatio?: number;
  shrugBase?: number;
  /** Remembered limb lengths, so knee/elbow angles work facing the camera too (see depth.ts). */
  lens?: SegmentLengths;
  /** Which way the person faces the camera this frame; faults only judged where the view shows them. */
  seen?: Seen;
};

/** Joints a move loads, so people who asked to go easy on them get gentler suggestions. */
export type Stress = 'knees' | 'wrists' | 'shoulders';

export type Exercise = {
  id: string;
  name: string;
  shortName: string;
  kind: ExerciseKind;
  /** MaterialCommunityIcons name. */
  icon: string;
  cameraTip: string;
  cues: string[];
  /** Fault id → label for checklists and summaries. */
  faults: Record<string, string>;
  partialMsg?: string;
  /** How much of the body must be in frame: whole body (default) or head-to-hips. */
  view?: 'full' | 'upper';
  /** Arms go overhead during reps, so the hands-up gesture must not pause it mid-set. */
  armsOverhead?: boolean;
  /**
   * Which way the person should face the camera. Camera angle is the biggest driver of
   * accuracy (a 2026 study: squat detection 0% at a poor side angle vs 95.5% diagonal).
   */
  facing?: Facing;
  /** 1 = beginner friendly, 2 = moderate, 3 = harder. */
  level?: 1 | 2 | 3;
  /** Main muscles / areas worked, for the exercise sheet and search. */
  muscles?: string;
  /** Joints this move loads (see Stress). */
  stress?: Stress[];
  /** Joints the exercise needs to see clearly; a function gets the better-visible body side. */
  keyJoints?: number[] | ((s: Side) => number[]);
  /** Rep exercises: start position, fully-worked position, and 0..1 depth. */
  isRest?: (v: number) => boolean;
  isActive?: (v: number) => boolean;
  progress?: (v: number) => number;
  read: (p: Pt[], ctx: ReadContext) => Reading;
};

/**
 * Push-up position seen head-on (phone on the floor in front of you): the torso points at the
 * camera, so it looks much shorter than the shoulders are wide, and the hands are below the shoulders.
 */
export function proneFacing(p: Pt[]): boolean {
  if (!allVisible(p, [5, 6])) return false;
  const sw = dist(p[5], p[6]);
  if (sw <= 0) return false;
  const wristsBelow = [9, 10].some((w) => p[w].v > 0.3 && p[w].y > Math.min(p[5].y, p[6].y) + 0.3 * sw);
  if (!wristsBelow) return false;
  if (!allVisible(p, [11, 12], 0.25)) return true; // hips hidden behind the shoulders: lying toward the camera
  const torso = dist(mid(p[5], p[6]), mid(p[11], p[12]));
  return torso < 0.9 * sw;
}

const need = (msg: string): Reading => ({ need: msg, metric: 0, faults: [], labels: [] });

export const kindLabel = (k: ExerciseKind): string =>
  k === 'reps' ? 'Rep counter' : k === 'hold' ? 'Timed hold' : 'Live monitor';

// ---------------------------------------------------------------------------

export const squat: Exercise = {
  id: 'squat',
  name: 'Squat',
  shortName: 'Squat',
  kind: 'reps',
  icon: 'human-handsdown',
  cameraTip: 'Any angle works: facing the phone, diagonal or side-on. Prop it 2–3 steps away so your hips, knees and feet are in view.',
  cues: [
    'Feet shoulder-width apart, toes slightly out',
    'Brace your core and keep your chest up',
    'Sit your hips back and down until thighs are parallel',
    'Knees track in line with your toes',
    'Drive up through your heels',
  ],
  faults: { lean: 'Leaning too far forward', valgus: 'Knees caving in', partial: 'Not deep enough' },
  partialMsg: 'Go deeper. Aim for thighs parallel to the floor.',
  isRest: (v) => v > 160,
  isActive: (v) => v < 100,
  progress: (v) => clamp01((170 - v) / 75),
  read(p, ctx) {
    const { side: s, vis } = pickSide(p, (s) => [s.hip, s.kn, s.an]);
    if (vis < 0.35) return need('Step back so your hips, knees and ankles are visible');
    const knee = jointAngle(p, s.hip, s.kn, s.an, ctx.lens);
    const lean = tiltFromVertical(p[s.hip], p[s.sh]);
    const faults: Fault[] = [];
    // Forward lean only shows from the side; facing the camera it can't be judged fairly.
    if (knee < 145 && lean > 45 && ctx.seen !== 'front') faults.push({ id: 'lean', msg: 'Keep your chest up', joints: [s.sh, s.hip] });
    if (knee < 145 && allVisible(p, [5, 6, 11, 12, 13, 14, 15, 16])) {
      const sw = dist(p[5], p[6]);
      const torso = dist(mid(p[5], p[6]), mid(p[11], p[12]));
      if (torso > 0 && sw / torso > 0.45) {
        // Facing the camera: knees should stay at least as wide as the ankles.
        const kneeW = Math.abs(p[13].x - p[14].x);
        const ankleW = Math.abs(p[15].x - p[16].x);
        if (kneeW < ankleW * 0.8) faults.push({ id: 'valgus', msg: 'Push your knees out', joints: [13, 14] });
      }
    }
    return {
      metric: knee,
      faults,
      labels: [{ joint: s.kn, value: knee }, { joint: s.hip, value: 180 - lean, tag: 'torso' }],
      downCue: 'Sit back and down',
      upCue: 'Drive up!',
    };
  },
};

export const pushup: Exercise = {
  id: 'pushup',
  name: 'Push-up',
  shortName: 'Push-up',
  kind: 'reps',
  icon: 'weight-lifter',
  cameraTip: 'Phone on the floor, facing you (head toward the phone) or side-on. Side-on also checks your hips.',
  cues: [
    'Hands just wider than shoulders',
    'Body in one straight line from head to heels',
    'Lower until elbows reach about 90°',
    'Keep elbows about 45° from your body',
    'Push the floor away to lock out',
  ],
  faults: { sag: 'Hips sagging', pike: 'Hips too high', partial: 'Not low enough' },
  partialMsg: 'Lower your chest further, to about 90° at the elbow.',
  isRest: (v) => v > 150,
  isActive: (v) => v < 95,
  progress: (v) => clamp01((160 - v) / 75),
  read(p, ctx) {
    const arm = pickSide(p, (s) => [s.sh, s.el, s.wr]);
    if (arm.vis >= 0.35 && proneFacing(p)) {
      // Facing the phone, head toward it: count elbow depth; the hip line can't be seen from here.
      const elbow = jointAngle(p, arm.side.sh, arm.side.el, arm.side.wr, ctx.lens);
      return { metric: elbow, faults: [], labels: [{ joint: arm.side.el, value: elbow }], downCue: 'Lower your chest', upCue: 'Push up!' };
    }
    const { side: s, vis } = pickSide(p, (s) => [s.sh, s.el, s.wr, s.hip, s.an]);
    if (vis < 0.35) return need('Get into push-up position, facing the phone or side-on');
    if (tiltFromVertical(p[s.sh], p[s.an]) < 50) return need('Get into push-up position, facing the phone or side-on');
    const elbow = jointAngle(p, s.sh, s.el, s.wr, ctx.lens);
    const line = angleAt(p[s.sh], p[s.hip], p[s.an]);
    const faults: Fault[] = [];
    if (line < 160) {
      faults.push(
        hipOffLine(p, s) > 0
          ? { id: 'sag', msg: 'Tighten your core, hips are sagging', joints: [s.hip] }
          : { id: 'pike', msg: 'Lower your hips into a straight line', joints: [s.hip] },
      );
    }
    return {
      metric: elbow,
      faults,
      labels: [{ joint: s.el, value: elbow }, { joint: s.hip, value: line, tag: 'body' }],
      downCue: 'Lower your chest',
      upCue: 'Push up!',
    };
  },
};

export const lunge: Exercise = {
  id: 'lunge',
  name: 'Lunge',
  shortName: 'Lunge',
  kind: 'reps',
  icon: 'walk',
  cameraTip: 'Any angle works. Keep your hips, knees and feet in view. Alternate legs; both sides count.',
  cues: [
    'Step forward into a long stance',
    'Keep your torso tall',
    'Lower until both knees are about 90°',
    'Front knee stays over the ankle',
    'Push through the front heel to stand',
  ],
  faults: { lean: 'Torso leaning', toes: 'Knee too far forward', partial: 'Not low enough' },
  partialMsg: 'Drop lower until your front knee reaches about 90°.',
  isRest: (v) => v > 155,
  isActive: (v) => v < 105,
  progress: (v) => clamp01((165 - v) / 70),
  read(p, ctx) {
    if (!allVisible(p, [11, 12, 13, 14, 15, 16], 0.25)) return need('Step back so both legs are visible');
    const kl = jointAngle(p, 11, 13, 15, ctx.lens);
    const kr = jointAngle(p, 12, 14, 16, ctx.lens);
    const front: Side = kl < kr ? LEFT : RIGHT;
    const knee = Math.min(kl, kr);
    const faults: Fault[] = [];
    const hips = mid(p[11], p[12]);
    const lean = tiltFromVertical(hips, mid(p[5], p[6]));
    if (knee < 140 && lean > 22) faults.push({ id: 'lean', msg: 'Keep your torso upright', joints: [5, 6, 11, 12] });
    if (knee < 130 && p[KP.nose].v > 0.3 && ctx.seen !== 'front') {
      // Facing direction from where the head is relative to the hips.
      const dir = Math.sign(p[KP.nose].x - hips.x);
      const shin = dist(p[front.kn], p[front.an]);
      if (dir !== 0 && (p[front.kn].x - p[front.an].x) * dir > 0.35 * shin) {
        faults.push({ id: 'toes', msg: 'Shift back, keep your knee over your ankle', joints: [front.kn] });
      }
    }
    return {
      metric: knee,
      faults,
      labels: [{ joint: 13, value: kl }, { joint: 14, value: kr }],
      downCue: 'Lower down',
      upCue: 'Drive up!',
    };
  },
};

export const curl: Exercise = {
  id: 'curl',
  name: 'Bicep curl',
  shortName: 'Curl',
  kind: 'reps',
  icon: 'arm-flex',
  cameraTip: 'Side-on or facing the camera with your upper body in frame. Works with or without weights.',
  view: 'upper',
  cues: [
    'Stand tall, elbows tucked at your sides',
    'Curl up without moving the upper arm',
    'Squeeze at the top',
    'Lower slowly to full extension',
    'No swinging from the hips',
  ],
  faults: { elbow: 'Elbow drifting forward', swing: 'Swinging the body', partial: 'Partial range' },
  partialMsg: 'Use the full range, from straight arm to a full squeeze.',
  isRest: (v) => v > 145,
  isActive: (v) => v < 55,
  progress: (v) => clamp01((160 - v) / 110),
  read(p) {
    const { side: s, vis } = pickSide(p, (s) => [s.sh, s.el, s.wr]);
    if (vis < 0.35) return need('Keep your shoulder, elbow and wrist in view');
    const elbow = angleAt(p[s.sh], p[s.el], p[s.wr]);
    const faults: Fault[] = [];
    if (tiltFromVertical(p[s.sh], p[s.el]) > 28) faults.push({ id: 'elbow', msg: 'Pin your elbow to your side', joints: [s.el] });
    if (p[s.hip].v > 0.35 && tiltFromVertical(p[s.hip], p[s.sh]) > 12) {
      faults.push({ id: 'swing', msg: "Stand still, don't swing", joints: [s.hip, s.sh] });
    }
    return { metric: elbow, faults, labels: [{ joint: s.el, value: elbow }], downCue: 'Lower slowly', upCue: 'Curl up' };
  },
};

export const press: Exercise = {
  id: 'press',
  name: 'Shoulder press',
  shortName: 'Press',
  kind: 'reps',
  icon: 'human-handsup',
  cameraTip: 'Face the camera with your upper body and hips in frame.',
  view: 'upper',
  armsOverhead: true,
  cues: [
    'Start with hands at shoulder height, elbows under wrists',
    'Brace your core and squeeze your glutes',
    'Press straight overhead to full lockout',
    'Keep both arms moving together',
    'Lower under control to shoulder height',
  ],
  faults: { uneven: 'Arms uneven', arch: 'Leaning back', partial: 'No full lockout' },
  partialMsg: 'Press all the way up until your arms are straight.',
  isRest: (v) => v < 100,
  isActive: (v) => v > 155,
  progress: (v) => clamp01((v - 90) / 75),
  read(p) {
    if (!allVisible(p, [5, 6, 7, 8, 9, 10])) return need('Face the camera with both arms in view');
    const eL = angleAt(p[5], p[7], p[9]);
    const eR = angleAt(p[6], p[8], p[10]);
    const shoulderY = Math.min(p[5].y, p[6].y);
    const sw = dist(p[5], p[6]);
    const rackFloor = Math.max(p[5].y, p[6].y) + 0.35 * sw;
    const raised = p[9].y < rackFloor && p[10].y < rackFloor;
    const overhead = p[9].y < shoulderY && p[10].y < shoulderY;
    // Ignore straight arms hanging down at the sides, without snapping to 0 when wrists are near shoulder rack height.
    const metric = raised ? (eL + eR) / 2 : 0;
    const faults: Fault[] = [];
    if (overhead && Math.abs(p[9].y - p[10].y) > 0.3 * dist(p[5], p[6])) {
      faults.push({ id: 'uneven', msg: 'Press both arms evenly', joints: [9, 10] });
    }
    if (allVisible(p, [11, 12]) && tiltFromVertical(mid(p[11], p[12]), mid(p[5], p[6])) > 12) {
      faults.push({ id: 'arch', msg: "Brace your core, don't lean back", joints: [11, 12] });
    }
    return {
      metric,
      faults,
      labels: [{ joint: 7, value: eL }, { joint: 8, value: eR }],
      downCue: 'Lower to your shoulders',
      upCue: 'Press up!',
    };
  },
};

export const jumpingJack: Exercise = {
  id: 'jack',
  name: 'Jumping jack',
  shortName: 'Jacks',
  kind: 'reps',
  icon: 'jump-rope',
  cameraTip: 'Face the camera with your whole body in frame, arms and feet included.',
  armsOverhead: true,
  cues: [
    'Start with feet together, arms at your sides',
    'Jump feet wider than shoulders',
    'Swing arms fully overhead',
    'Land softly on the balls of your feet',
    'Keep a steady rhythm',
  ],
  faults: { arms: 'Arms not overhead', legs: 'Feet not wide enough', partial: 'Half jacks' },
  partialMsg: 'Go bigger: arms all the way up and feet wide.',
  isRest: (v) => v < 30,
  isActive: (v) => v > 75,
  progress: (v) => clamp01(v / 85),
  read(p) {
    if (!allVisible(p, [5, 6, 9, 10, 11, 12, 15, 16])) return need('Face the camera with your whole body visible');
    const sw = dist(p[5], p[6]);
    const torso = dist(mid(p[5], p[6]), mid(p[11], p[12]));
    if (sw <= 0 || torso <= 0) return need('Face the camera with your whole body visible');
    const arms = clamp01((mid(p[5], p[6]).y - (p[9].y + p[10].y) / 2) / (torso * 0.9));
    const legs = clamp01((Math.abs(p[15].x - p[16].x) / sw - 0.9) / 0.9);
    const faults: Fault[] = [];
    if (legs > 0.8 && arms < 0.4) faults.push({ id: 'arms', msg: 'Raise your arms overhead', joints: [9, 10] });
    if (arms > 0.8 && legs < 0.3) faults.push({ id: 'legs', msg: 'Jump your feet wider', joints: [15, 16] });
    return { metric: (100 * (arms + legs)) / 2, faults, labels: [] };
  },
};

export const plank: Exercise = {
  id: 'plank',
  name: 'Plank',
  shortName: 'Plank',
  kind: 'hold',
  icon: 'timer-outline',
  cameraTip: 'Phone at floor level, side-on, whole body visible. The timer only runs while your form is good.',
  cues: [
    'Elbows directly under shoulders',
    'Straight line from head to heels',
    'Squeeze glutes and brace your abs',
    'Keep your neck neutral, eyes to the floor',
    'Breathe steadily',
  ],
  faults: { sag: 'Hips sagging', pike: 'Hips too high' },
  read(p) {
    const { side: s, vis } = pickSide(p, (s) => [s.sh, s.hip, s.an]);
    if (vis < 0.35) return need('Turn side-on so your whole body is visible');
    if (tiltFromVertical(p[s.sh], p[s.an]) < 55) return need('Get into plank position, side-on to the camera');
    const line = angleAt(p[s.sh], p[s.hip], p[s.an]);
    const faults: Fault[] = [];
    if (line < 162) {
      faults.push(
        hipOffLine(p, s) > 0
          ? { id: 'sag', msg: "Lift your hips, they're sagging", joints: [s.hip] }
          : { id: 'pike', msg: 'Lower your hips into a straight line', joints: [s.hip] },
      );
    }
    return { metric: line, faults, labels: [{ joint: s.hip, value: line, tag: 'body' }] };
  },
};

export const posture: Exercise = {
  id: 'posture',
  name: 'Posture check',
  shortName: 'Posture',
  kind: 'monitor',
  icon: 'chair-rolling',
  cameraTip:
    'For desk work: face the front camera, or sit side-on. Sit up straight and tap Calibrate once for the best slouch detection.',
  view: 'upper',
  cues: [
    'Ears stacked over shoulders',
    'Shoulders relaxed and level',
    'Chest open, sit tall on your sit bones',
    'Screen at eye level',
    'Stand up and move every 30–45 minutes',
  ],
  faults: { head: 'Forward head', slouch: 'Slouching', tilt: 'Uneven shoulders', headtilt: 'Head tilted' },
  read(p, ctx) {
    if (!allVisible(p, [0, 5, 6])) return need('Make sure your head and shoulders are visible');
    const sw = dist(p[5], p[6]);
    const sm = mid(p[5], p[6]);
    const neckLen = dist(p[0], sm);
    const faults: Fault[] = [];
    const labels: AngleLabel[] = [];
    let metric: number;
    if (sw < 0.9 * neckLen) {
      // Side view: shoulders overlap.
      const s = p[3].v + p[5].v >= p[4].v + p[6].v ? LEFT : RIGHT;
      const neck = tiltFromVertical(p[s.sh], p[s.ear]);
      metric = neck;
      labels.push({ joint: s.ear, value: neck, tag: 'neck' });
      if (neck > 22) faults.push({ id: 'head', msg: 'Pull your head back over your shoulders', joints: [s.ear, s.sh] });
      if (p[s.hip].v > 0.35) {
        const lean = tiltFromVertical(p[s.hip], p[s.sh]);
        labels.push({ joint: s.sh, value: lean, tag: 'lean' });
        if (lean > 18) faults.push({ id: 'slouch', msg: 'Sit up tall', joints: [s.sh, s.hip] });
      }
    } else {
      // Front view.
      const tilt = tiltFromHorizontal(p[5], p[6]);
      const ratio = (sm.y - p[0].y) / sw;
      ctx.lastFrontRatio = ratio;
      metric = ratio * 100;
      labels.push({ joint: 6, value: tilt, tag: 'tilt' });
      if (tilt > 6) faults.push({ id: 'tilt', msg: 'Level your shoulders', joints: [5, 6] });
      if (allVisible(p, [1, 2]) && tiltFromHorizontal(p[1], p[2]) > 10) {
        faults.push({ id: 'headtilt', msg: 'Straighten your head', joints: [0] });
      }
      if (ctx.postureBaseline !== undefined && ratio < ctx.postureBaseline * 0.82) {
        faults.push({ id: 'slouch', msg: "You're slouching. Lift your chest", joints: [0, 5, 6] });
      }
    }
    return { metric, faults, labels };
  },
};

/** Corrective hold for forward-head posture ("text neck"). Needs a side view to see the ear over the shoulder. */
export const chinTuck: Exercise = {
  id: 'chintuck',
  name: 'Chin tuck',
  shortName: 'Chin tuck',
  kind: 'hold',
  icon: 'head-check-outline',
  cameraTip: 'Sit or stand side-on to the camera with your head and shoulders in view. The timer runs while your ear stays over your shoulder.',
  view: 'upper',
  cues: [
    'Sit tall and look straight ahead',
    'Glide your chin straight back, like making a double chin',
    'Keep your eyes level. Do not nod down',
    'Feel a gentle stretch at the base of your skull',
    'Breathe and hold',
  ],
  faults: { head: 'Head drifting forward', down: 'Looking down' },
  read(p) {
    if (!allVisible(p, [5, 6]) || (p[3].v < VISIBLE_EAR && p[4].v < VISIBLE_EAR)) return need('Turn side-on with your head and shoulders in view');
    const sw = dist(p[5], p[6]);
    const s = p[3].v + p[5].v >= p[4].v + p[6].v ? LEFT : RIGHT;
    const neckLen = dist(p[s.ear], p[s.sh]);
    if (sw > 0.9 * neckLen) return need('Turn sideways so I can see the side of your head');
    const neck = tiltFromVertical(p[s.sh], p[s.ear]);
    const faults: Fault[] = [];
    if (neck > 14) faults.push({ id: 'head', msg: 'Tuck your chin. Pull your head back', joints: [s.ear, s.sh] });
    // Nose well below the ear means nodding down instead of gliding back.
    if (p[KP.nose].v > 0.3 && p[KP.nose].y - p[s.ear].y > 0.45 * neckLen) {
      faults.push({ id: 'down', msg: 'Eyes level, glide back instead of nodding', joints: [KP.nose] });
    }
    return { metric: neck, faults, labels: [{ joint: s.ear, value: neck, tag: 'neck' }] };
  },
};

/** Corrective upper-back move for slouching: raise straight arms into a Y. */
export const yRaise: Exercise = {
  id: 'yraise',
  name: 'Y raise',
  shortName: 'Y raise',
  kind: 'reps',
  icon: 'human-handsup',
  cameraTip: 'Face the camera, sitting or standing, with your head, arms and shoulders in view.',
  view: 'upper',
  armsOverhead: true,
  cues: [
    'Start with hands at shoulder height, elbows bent like a goalpost',
    'Squeeze your shoulder blades back and down',
    'Reach up and out into a Y shape with straight arms',
    'Keep your ribs down, no arching',
    'Lower slowly back to the goalpost',
  ],
  faults: { uneven: 'Arms uneven', arch: 'Leaning back', partial: 'Not reaching high enough' },
  partialMsg: 'Reach all the way up into a tall Y.',
  isRest: (v) => v < 35,
  isActive: (v) => v > 85,
  progress: (v) => clamp01((v - 15) / 75),
  read(p) {
    if (!allVisible(p, [5, 6, 9, 10])) return need('Face the camera with both arms and shoulders in view');
    const sw = dist(p[5], p[6]);
    if (sw <= 0) return need('Face the camera with both arms and shoulders in view');
    const shY = (p[5].y + p[6].y) / 2;
    // Wrist height above the shoulders, in shoulder-widths (≈0 at goalpost, ≈1.3+ in a full Y).
    const lift = (shY - (p[9].y + p[10].y) / 2) / sw;
    const metric = Math.max(0, (lift / 1.3) * 100);
    const faults: Fault[] = [];
    if (lift > 0.5 && Math.abs(p[9].y - p[10].y) > 0.35 * sw) faults.push({ id: 'uneven', msg: 'Raise both arms evenly', joints: [9, 10] });
    if (allVisible(p, [11, 12]) && tiltFromVertical(mid(p[11], p[12]), mid(p[5], p[6])) > 12) {
      faults.push({ id: 'arch', msg: 'Ribs down, do not lean back', joints: [11, 12] });
    }
    return { metric, faults, labels: [], downCue: 'Back to goalpost', upCue: 'Reach up into a Y' };
  },
};

const VISIBLE_EAR = 0.3;

// ---------------------------------------------------------------------------
// Added in v1.6: more beginner-friendly strength, cardio, core and desk-relief moves.
// Each one is judged only from what MoveNet's 17 points can see reliably.

/** Hips off the shoulder→knee line (knee push-up): positive = sagging, negative = piked. */
function hipOffKneeLine(p: Pt[], s: Side): number {
  const sh = p[s.sh], hip = p[s.hip], kn = p[s.kn];
  const dx = kn.x - sh.x;
  const t = (hip.x - sh.x) / (Math.abs(dx) < 1e-6 ? 1e-6 : dx);
  return hip.y - (sh.y + t * (kn.y - sh.y));
}

export const kneePushup: Exercise = {
  id: 'kneepushup',
  name: 'Knee push-up',
  shortName: 'Knee push-up',
  kind: 'reps',
  icon: 'weight-lifter',
  cameraTip: 'Phone on the floor, facing you (head toward the phone) or side-on. Side-on also checks your hips.',
  cues: [
    'Knees on a mat, hands just wider than shoulders',
    'One straight line from your head to your knees',
    'Lower your chest until elbows reach about 90°',
    'Keep elbows about 45° from your body',
    'Push the floor away',
  ],
  faults: { sag: 'Hips sagging', pike: 'Hips too high', partial: 'Not low enough' },
  partialMsg: 'Lower your chest further, to about 90° at the elbow.',
  isRest: (v) => v > 150,
  isActive: (v) => v < 95,
  progress: (v) => clamp01((160 - v) / 75),
  read(p, ctx) {
    const arm = pickSide(p, (s) => [s.sh, s.el, s.wr]);
    if (arm.vis >= 0.35 && proneFacing(p)) {
      const elbow = jointAngle(p, arm.side.sh, arm.side.el, arm.side.wr, ctx.lens);
      return { metric: elbow, faults: [], labels: [{ joint: arm.side.el, value: elbow }], downCue: 'Lower your chest', upCue: 'Push up!' };
    }
    const { side: s, vis } = pickSide(p, (s) => [s.sh, s.el, s.wr, s.hip, s.kn]);
    if (vis < 0.35) return need('Get onto your hands and knees, facing the phone or side-on');
    if (tiltFromVertical(p[s.sh], p[s.kn]) < 45) return need('Get onto your hands and knees, facing the phone or side-on');
    const elbow = jointAngle(p, s.sh, s.el, s.wr, ctx.lens);
    const line = angleAt(p[s.sh], p[s.hip], p[s.kn]);
    const faults: Fault[] = [];
    if (line < 158) {
      faults.push(
        hipOffKneeLine(p, s) > 0
          ? { id: 'sag', msg: 'Tighten your core, hips are sagging', joints: [s.hip] }
          : { id: 'pike', msg: 'Lower your hips into a straight line', joints: [s.hip] },
      );
    }
    return {
      metric: elbow,
      faults,
      labels: [{ joint: s.el, value: elbow }, { joint: s.hip, value: line, tag: 'body' }],
      downCue: 'Lower your chest',
      upCue: 'Push up!',
    };
  },
};

export const sumoSquat: Exercise = {
  id: 'sumosquat',
  name: 'Sumo squat',
  shortName: 'Sumo',
  kind: 'reps',
  icon: 'human-handsdown',
  cameraTip: 'Face the camera with your whole body in frame. Wide stance, toes turned out.',
  cues: [
    'Feet wide, toes turned out about 45°',
    'Hands together at your chest',
    'Sit straight down between your heels',
    'Push your knees out over your toes',
    'Squeeze your glutes to stand',
  ],
  faults: { valgus: 'Knees caving in', lean: 'Leaning to one side', partial: 'Not deep enough' },
  partialMsg: 'Sit lower, aim for thighs close to parallel.',
  isRest: (v) => v > 160,
  isActive: (v) => v < 110,
  progress: (v) => clamp01((170 - v) / 65),
  read(p) {
    if (!allVisible(p, [11, 12, 13, 14, 15, 16], 0.25)) return need('Face the camera with your hips, knees and feet visible');
    const kl = angleAt(p[11], p[13], p[15]);
    const kr = angleAt(p[12], p[14], p[16]);
    const knee = (kl + kr) / 2;
    const faults: Fault[] = [];
    if (knee < 145) {
      const kneeW = Math.abs(p[13].x - p[14].x);
      const ankleW = Math.abs(p[15].x - p[16].x);
      if (kneeW < ankleW * 0.9) faults.push({ id: 'valgus', msg: 'Push your knees out', joints: [13, 14] });
      if (allVisible(p, [5, 6]) && tiltFromVertical(mid(p[11], p[12]), mid(p[5], p[6])) > 15) {
        faults.push({ id: 'lean', msg: 'Stay centered, chest tall', joints: [5, 6, 11, 12] });
      }
    }
    return {
      metric: knee,
      faults,
      labels: [{ joint: 13, value: kl }, { joint: 14, value: kr }],
      downCue: 'Sit down between your heels',
      upCue: 'Stand tall!',
    };
  },
};

export const gluteBridge: Exercise = {
  id: 'bridge',
  name: 'Glute bridge',
  shortName: 'Bridge',
  kind: 'reps',
  icon: 'bridge',
  cameraTip: 'Lie on your back side-on to the camera, phone at floor level, knees bent and feet flat.',
  cues: [
    'Lie on your back, knees bent, feet flat near your hips',
    'Arms by your sides, palms down',
    'Squeeze your glutes and lift your hips',
    'Make one straight line from shoulders to knees',
    'Lower slowly, one vertebra at a time',
  ],
  faults: { feet: 'Feet too far away', partial: 'Hips not high enough' },
  partialMsg: 'Lift higher, until your shoulders, hips and knees are in one line.',
  isRest: (v) => v < 145,
  isActive: (v) => v > 162,
  progress: (v) => clamp01((v - 130) / 35),
  read(p) {
    const { side: s, vis } = pickSide(p, (s) => [s.sh, s.hip, s.kn, s.an]);
    if (vis < 0.35) return need('Lie side-on so your shoulders, hips and knees are visible');
    if (tiltFromVertical(p[s.sh], p[s.hip]) < 50) return need('Lie on your back with your knees bent');
    const hip = angleAt(p[s.sh], p[s.hip], p[s.kn]);
    const knee = angleAt(p[s.hip], p[s.kn], p[s.an]);
    const faults: Fault[] = [];
    if (knee > 130) faults.push({ id: 'feet', msg: 'Walk your feet closer to your hips', joints: [s.kn, s.an] });
    return { metric: hip, faults, labels: [{ joint: s.hip, value: hip, tag: 'hips' }], downCue: 'Lower slowly', upCue: 'Squeeze and lift!' };
  },
};

export const tricepDip: Exercise = {
  id: 'dip',
  name: 'Chair dip',
  shortName: 'Dip',
  kind: 'reps',
  icon: 'seat-recline-normal',
  cameraTip: 'Use a sturdy chair. Face the phone or stand it to your side, with your arms and hips in view.',
  cues: [
    'Hands on the chair edge behind you, fingers forward',
    'Walk your feet out, knees bent to start',
    'Bend your elbows straight back to about 90°',
    'Keep your back close to the chair',
    'Press up until your arms are straight',
  ],
  faults: { lean: 'Drifting away from the chair', partial: 'Not low enough' },
  partialMsg: 'Bend your elbows further, to about 90°.',
  isRest: (v) => v > 150,
  isActive: (v) => v < 100,
  progress: (v) => clamp01((165 - v) / 70),
  read(p, ctx) {
    const { side: s, vis } = pickSide(p, (s) => [s.sh, s.el, s.wr, s.hip]);
    if (vis < 0.35) return need('Make sure your arms and hips are in view');
    if (p[s.wr].y < p[s.sh].y) return need('Put your hands on the chair edge behind you');
    const elbow = jointAngle(p, s.sh, s.el, s.wr, ctx.lens);
    const faults: Fault[] = [];
    if (ctx.seen !== 'front' && tiltFromVertical(p[s.hip], p[s.sh]) > 28) faults.push({ id: 'lean', msg: 'Stay close to the chair, chest up', joints: [s.sh, s.hip] });
    return { metric: elbow, faults, labels: [{ joint: s.el, value: elbow }], downCue: 'Bend your elbows back', upCue: 'Press up!' };
  },
};

export const sideLunge: Exercise = {
  id: 'sidelunge',
  name: 'Side lunge',
  shortName: 'Side lunge',
  kind: 'reps',
  icon: 'walk',
  cameraTip: 'Face the camera with your whole body in frame. Alternate sides; both count.',
  cues: [
    'Start with feet wide, toes forward',
    'Shift your hips to one side and bend that knee',
    'Keep the other leg straight',
    'Chest up, back flat',
    'Push back to the middle',
  ],
  faults: { trail: 'Other leg bending', lean: 'Chest dropping', partial: 'Not deep enough' },
  partialMsg: 'Sit deeper into the bent leg.',
  isRest: (v) => v > 155,
  isActive: (v) => v < 115,
  progress: (v) => clamp01((165 - v) / 55),
  read(p) {
    if (!allVisible(p, [11, 12, 13, 14, 15, 16], 0.25)) return need('Face the camera with both legs visible');
    const kl = angleAt(p[11], p[13], p[15]);
    const kr = angleAt(p[12], p[14], p[16]);
    const bent = Math.min(kl, kr);
    const straight = Math.max(kl, kr);
    const faults: Fault[] = [];
    if (bent < 135) {
      if (straight < 150) faults.push({ id: 'trail', msg: 'Keep the other leg straight', joints: kl < kr ? [14] : [13] });
      if (allVisible(p, [5, 6]) && tiltFromVertical(mid(p[11], p[12]), mid(p[5], p[6])) > 30) {
        faults.push({ id: 'lean', msg: 'Lift your chest', joints: [5, 6] });
      }
    }
    return { metric: bent, faults, labels: [{ joint: 13, value: kl }, { joint: 14, value: kr }], downCue: 'Sit to the side', upCue: 'Push back!' };
  },
};

export const wallSit: Exercise = {
  id: 'wallsit',
  name: 'Wall sit',
  shortName: 'Wall sit',
  kind: 'hold',
  icon: 'wall',
  cameraTip: 'Back against a wall, facing the phone or side-on, hips to feet in view. The timer runs while your thighs are near parallel.',
  cues: [
    'Back flat against the wall',
    'Slide down until your knees are at about 90°',
    'Knees over your ankles',
    'Weight in your heels',
    'Breathe steadily',
  ],
  faults: { high: 'Not low enough', lean: 'Back off the wall' },
  read(p, ctx) {
    const { side: s, vis } = pickSide(p, (s) => [s.hip, s.kn, s.an]);
    if (vis < 0.35) return need('Make sure your hips, knees and feet are in view');
    const knee = jointAngle(p, s.hip, s.kn, s.an, ctx.lens);
    if (knee > 150) return need('Slide down the wall until your knees bend');
    const faults: Fault[] = [];
    if (knee > 118) faults.push({ id: 'high', msg: 'Slide lower, thighs toward parallel', joints: [s.kn] });
    if (ctx.seen !== 'front' && tiltFromVertical(p[s.hip], p[s.sh]) > 22) faults.push({ id: 'lean', msg: 'Keep your back flat on the wall', joints: [s.sh, s.hip] });
    return { metric: knee, faults, labels: [{ joint: s.kn, value: knee }] };
  },
};

export const highKnees: Exercise = {
  id: 'highknees',
  name: 'High knees',
  shortName: 'High knees',
  kind: 'reps',
  icon: 'run-fast',
  cameraTip: 'Face the camera with your whole body in frame. Each knee lift counts.',
  armsOverhead: false,
  cues: [
    'Stand tall, core tight',
    'Drive one knee up to hip height',
    'Switch legs quickly, like running on the spot',
    'Pump your arms',
    'Land softly on the balls of your feet',
  ],
  faults: { lean: 'Leaning back', partial: 'Knees too low' },
  partialMsg: 'Drive your knees up to hip height.',
  isRest: (v) => v < 30,
  isActive: (v) => v > 75,
  progress: (v) => clamp01(v / 85),
  read(p) {
    if (!allVisible(p, [5, 6, 11, 12, 13, 14])) return need('Face the camera with your hips and knees visible');
    const torso = dist(mid(p[5], p[6]), mid(p[11], p[12]));
    if (torso <= 0) return need('Face the camera with your whole body visible');
    const lift = (hip: Pt, kn: Pt) => clamp01(((hip.y - kn.y) / torso + 0.85) / 0.8);
    const metric = 100 * Math.max(lift(p[11], p[13]), lift(p[12], p[14]));
    const faults: Fault[] = [];
    if (tiltFromVertical(mid(p[11], p[12]), mid(p[5], p[6])) > 20) faults.push({ id: 'lean', msg: 'Stay tall, don’t lean back', joints: [5, 6] });
    return { metric, faults, labels: [], upCue: 'Knees up!' };
  },
};

export const mountainClimber: Exercise = {
  id: 'climber',
  name: 'Mountain climber',
  shortName: 'Climbers',
  kind: 'reps',
  icon: 'image-filter-hdr',
  cameraTip: 'Phone at floor level, side-on, whole body visible. Each knee drive counts.',
  cues: [
    'Start in a high plank, hands under shoulders',
    'Drive one knee toward your chest',
    'Switch legs with a quick rhythm',
    'Keep your hips level with your shoulders',
    'Keep breathing',
  ],
  faults: { pike: 'Hips too high', partial: 'Knees not reaching' },
  partialMsg: 'Bring your knee closer to your chest.',
  isRest: (v) => v > 145,
  isActive: (v) => v < 100,
  progress: (v) => clamp01((160 - v) / 60),
  read(p) {
    const { side: s, vis } = pickSide(p, (s) => [s.sh, s.wr, s.hip]);
    if (vis < 0.35 || !allVisible(p, [13, 14], 0.25)) return need('Turn side-on so your whole body is visible');
    if (tiltFromVertical(p[s.sh], p[s.hip]) < 45) return need('Get into a high plank, side-on to the camera');
    const hl = angleAt(p[5], p[11], p[13]);
    const hr = angleAt(p[6], p[12], p[14]);
    const torso = dist(p[s.sh], p[s.hip]);
    const faults: Fault[] = [];
    if (p[s.sh].y - p[s.hip].y > 0.3 * torso) faults.push({ id: 'pike', msg: 'Lower your hips to shoulder height', joints: [s.hip] });
    return { metric: Math.min(hl, hr), faults, labels: [], upCue: 'Drive!' };
  },
};

export const sidePlank: Exercise = {
  id: 'sideplank',
  name: 'Side plank',
  shortName: 'Side plank',
  kind: 'hold',
  icon: 'format-italic',
  cameraTip: 'Face the camera, phone at floor level, whole body visible. Switch sides between sets.',
  cues: [
    'Elbow under your shoulder',
    'Stack your feet, or bend the bottom knee to make it easier',
    'Lift your hips into a straight line',
    'Keep your chest facing the camera',
    'Breathe steadily',
  ],
  faults: { sag: 'Hips dropping', pike: 'Hips too high' },
  read(p) {
    const { side: s, vis } = pickSide(p, (s) => [s.sh, s.hip, s.an]);
    if (vis < 0.35) return need('Face the camera so your whole body is visible');
    if (tiltFromVertical(p[s.sh], p[s.an]) < 45) return need('Get into a side plank on your forearm');
    const line = angleAt(p[s.sh], p[s.hip], p[s.an]);
    const faults: Fault[] = [];
    if (line < 160) {
      faults.push(
        hipOffLine(p, s) > 0
          ? { id: 'sag', msg: 'Lift your hips up', joints: [s.hip] }
          : { id: 'pike', msg: 'Lower your hips into a straight line', joints: [s.hip] },
      );
    }
    return { metric: line, faults, labels: [{ joint: s.hip, value: line, tag: 'body' }] };
  },
};

export const neckStretch: Exercise = {
  id: 'neckstretch',
  name: 'Neck side stretch',
  shortName: 'Neck stretch',
  kind: 'hold',
  icon: 'head-sync-outline',
  cameraTip: 'Sit or stand facing the camera with your head and shoulders in view. The timer runs while your head is tilted.',
  view: 'upper',
  cues: [
    'Sit tall, shoulders relaxed and down',
    'Slowly tilt one ear toward your shoulder',
    'Keep looking straight ahead',
    'Feel a gentle stretch, never pain',
    'Switch sides between sets',
  ],
  faults: { reach: 'Not tilting far enough', shrug: 'Shoulder lifting' },
  read(p) {
    if (!allVisible(p, [5, 6]) || p[3].v < VISIBLE_EAR || p[4].v < VISIBLE_EAR) return need('Face the camera with your head and shoulders in view');
    const tilt = tiltFromHorizontal(p[3], p[4]);
    const faults: Fault[] = [];
    if (tilt < 16) faults.push({ id: 'reach', msg: 'Tilt your ear toward your shoulder', joints: [3, 4] });
    if (tiltFromHorizontal(p[5], p[6]) > 8) faults.push({ id: 'shrug', msg: 'Let both shoulders drop', joints: [5, 6] });
    return { metric: tilt, faults, labels: [{ joint: 0, value: tilt, tag: 'tilt' }] };
  },
};

export const shoulderShrug: Exercise = {
  id: 'shrug',
  name: 'Shoulder shrug & drop',
  shortName: 'Shrugs',
  kind: 'reps',
  icon: 'human-greeting-variant',
  cameraTip: 'Face the camera, sitting or standing, with your head and shoulders in view.',
  view: 'upper',
  cues: [
    'Sit tall, arms relaxed',
    'Lift both shoulders up toward your ears',
    'Hold for a second',
    'Roll them back and let them drop fully',
    'Breathe out as they drop',
  ],
  faults: { uneven: 'Shoulders uneven', partial: 'Small shrug' },
  partialMsg: 'Lift your shoulders higher, right up toward your ears.',
  isRest: (v) => v < 30,
  isActive: (v) => v > 70,
  progress: (v) => clamp01(v / 80),
  read(p, ctx) {
    if (!allVisible(p, [5, 6]) || p[3].v < VISIBLE_EAR || p[4].v < VISIBLE_EAR) return need('Face the camera with your head and shoulders in view');
    const sw = dist(p[5], p[6]);
    if (sw <= 0) return need('Face the camera with your head and shoulders in view');
    // Gap between ears and shoulders, in shoulder-widths. It shrinks when you shrug. The relaxed
    // gap is learned from the largest recent value, so it adapts to each person and camera.
    const gap = ((p[5].y + p[6].y) / 2 - (p[3].y + p[4].y) / 2) / sw;
    ctx.shrugBase = Math.max(gap, (ctx.shrugBase ?? gap) * 0.998);
    const metric = 100 * clamp01((ctx.shrugBase - gap) / (0.35 * ctx.shrugBase));
    const faults: Fault[] = [];
    if (metric > 40 && tiltFromHorizontal(p[5], p[6]) > 8) faults.push({ id: 'uneven', msg: 'Lift both shoulders evenly', joints: [5, 6] });
    return { metric, faults, labels: [], downCue: 'Roll back and drop', upCue: 'Shoulders to ears' };
  },
};

export const sideBend: Exercise = {
  id: 'sidebend',
  name: 'Standing side bend',
  shortName: 'Side bend',
  kind: 'reps',
  icon: 'human-handsup',
  cameraTip: 'Face the camera with your upper body and hips in view. Alternate sides; both count.',
  view: 'upper',
  armsOverhead: true,
  cues: [
    'Stand tall, feet hip-width apart',
    'Reach one arm up and over your head',
    'Bend sideways from your waist',
    'Keep your hips still and chest facing forward',
    'Come back to center and switch',
  ],
  faults: { partial: 'Small bend' },
  partialMsg: 'Reach further over to the side.',
  isRest: (v) => v < 6,
  isActive: (v) => v > 15,
  progress: (v) => clamp01(v / 20),
  read(p) {
    if (!allVisible(p, [5, 6, 11, 12])) return need('Face the camera with your shoulders and hips in view');
    const bend = tiltFromVertical(mid(p[11], p[12]), mid(p[5], p[6]));
    return { metric: bend, faults: [], labels: [{ joint: 6, value: bend, tag: 'bend' }], downCue: 'Back to center', upCue: 'Reach over' };
  },
};

export const EXERCISES: Exercise[] = [
  squat,
  sumoSquat,
  pushup,
  kneePushup,
  lunge,
  sideLunge,
  curl,
  press,
  tricepDip,
  wallSit,
  jumpingJack,
  highKnees,
  mountainClimber,
  plank,
  sidePlank,
  gluteBridge,
  posture,
  chinTuck,
  yRaise,
  neckStretch,
  shoulderShrug,
  sideBend,
];

type Meta = Pick<Exercise, 'facing' | 'keyJoints' | 'level' | 'muscles' | 'stress'>;

/** Camera setup per exercise (the facing that tracks best, joints that must be visible) plus difficulty and muscles. */
const SETUP: Record<string, Meta> = {
  squat: { facing: 'any', keyJoints: (s) => [s.sh, s.hip, s.kn, s.an], level: 1, muscles: 'Thighs, glutes', stress: ['knees'] },
  sumosquat: { facing: 'front', keyJoints: [11, 12, 13, 14, 15, 16], level: 1, muscles: 'Inner thighs, glutes', stress: ['knees'] },
  pushup: { facing: 'any', keyJoints: (s) => [s.sh, s.el, s.wr, s.hip, s.an], level: 2, muscles: 'Chest, arms, core', stress: ['wrists', 'shoulders'] },
  kneepushup: { facing: 'any', keyJoints: (s) => [s.sh, s.el, s.wr, s.hip, s.kn], level: 1, muscles: 'Chest, arms', stress: ['wrists'] },
  lunge: { facing: 'any', keyJoints: [11, 12, 13, 14, 15, 16], level: 2, muscles: 'Thighs, glutes, balance', stress: ['knees'] },
  sidelunge: { facing: 'front', keyJoints: [11, 12, 13, 14, 15, 16], level: 2, muscles: 'Inner thighs, glutes, hips', stress: ['knees'] },
  curl: { facing: 'any', keyJoints: (s) => [s.sh, s.el, s.wr], level: 1, muscles: 'Biceps' },
  press: { facing: 'front', keyJoints: [5, 6, 7, 8, 9, 10], level: 1, muscles: 'Shoulders, arms', stress: ['shoulders'] },
  dip: { facing: 'any', keyJoints: (s) => [s.sh, s.el, s.wr, s.hip], level: 2, muscles: 'Triceps, shoulders', stress: ['wrists', 'shoulders'] },
  wallsit: { facing: 'any', keyJoints: (s) => [s.sh, s.hip, s.kn, s.an], level: 2, muscles: 'Thighs, endurance', stress: ['knees'] },
  jack: { facing: 'front', keyJoints: [5, 6, 9, 10, 11, 12, 15, 16], level: 1, muscles: 'Full body, heart', stress: ['knees'] },
  highknees: { facing: 'front', keyJoints: [5, 6, 11, 12, 13, 14], level: 2, muscles: 'Legs, heart', stress: ['knees'] },
  climber: { facing: 'side', keyJoints: (s) => [s.sh, s.wr, s.hip, 13, 14], level: 3, muscles: 'Core, shoulders, heart', stress: ['wrists'] },
  plank: { facing: 'side', keyJoints: (s) => [s.sh, s.hip, s.an], level: 2, muscles: 'Core', stress: ['wrists'] },
  sideplank: { facing: 'any', keyJoints: (s) => [s.sh, s.hip, s.an], level: 3, muscles: 'Obliques, core', stress: ['shoulders'] },
  bridge: { facing: 'side', keyJoints: (s) => [s.sh, s.hip, s.kn, s.an], level: 1, muscles: 'Glutes, lower back' },
  posture: { facing: 'any', keyJoints: [0, 5, 6], level: 1, muscles: 'Neck, upper back' },
  chintuck: { facing: 'side', keyJoints: (s) => [s.ear, s.sh], level: 1, muscles: 'Deep neck muscles' },
  yraise: { facing: 'front', keyJoints: [5, 6, 9, 10], level: 1, muscles: 'Upper back, shoulders' },
  neckstretch: { facing: 'front', keyJoints: [3, 4, 5, 6], level: 1, muscles: 'Neck, upper traps' },
  shrug: { facing: 'front', keyJoints: [3, 4, 5, 6], level: 1, muscles: 'Shoulders, upper traps' },
  sidebend: { facing: 'front', keyJoints: [5, 6, 11, 12], level: 1, muscles: 'Sides of the waist, back' },
};
for (const e of EXERCISES) Object.assign(e, SETUP[e.id]);

export const exerciseById = (id: string): Exercise => EXERCISES.find((e) => e.id === id) ?? squat;
