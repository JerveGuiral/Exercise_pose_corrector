/**
 * Ready-made guided sessions: short multi-exercise workouts for a goal or a moment of the day.
 * They run on the camera back to back like the posture-fix routines. Pure TypeScript, tested.
 */
import { exerciseById } from './exercises';
import type { Routine, RoutineStep } from './routines';
import { estimateMinutes } from './routines';

/** What a session helps with. Matches the onboarding goals. */
export type Focus = 'posture' | 'pain' | 'strength' | 'cardio' | 'core' | 'mobility';

export type Session = Routine & {
  /** One line under the title. */
  tagline: string;
  icon: string;
  /** 1 = anyone can do it, 3 = sweaty. */
  level: 1 | 2 | 3;
  focus: Focus[];
  /** Good for a quick break at a desk (no floor work). */
  desk?: boolean;
};

const s = (exerciseId: string, n: number, sets?: number): RoutineStep => {
  const kind = exerciseById(exerciseId).kind;
  return kind === 'hold' ? { exerciseId, holdSeconds: n, sets } : { exerciseId, targetReps: n, sets };
};

export const SESSIONS: Session[] = [
  {
    id: 's-desk',
    title: '3-minute desk break',
    tagline: 'Undo the hunch without leaving your chair',
    why: 'Long sitting pulls your head forward and rounds your shoulders. This resets both in three minutes.',
    icon: 'chair-rolling',
    level: 1,
    focus: ['posture', 'pain'],
    desk: true,
    steps: [s('neckstretch', 20), s('shrug', 10), s('chintuck', 20), s('yraise', 8)],
  },
  {
    id: 's-neck',
    title: 'Neck & shoulder relief',
    tagline: 'Gentle moves for a stiff neck',
    why: 'Stretch the tight side, then strengthen the deep neck and upper-back muscles that hold your head up.',
    icon: 'head-heart-outline',
    level: 1,
    focus: ['pain', 'posture', 'mobility'],
    desk: true,
    steps: [s('chintuck', 20, 2), s('neckstretch', 20, 2), s('shrug', 12), s('yraise', 10)],
  },
  {
    id: 's-wake',
    title: 'Morning wake-up',
    tagline: 'Loosen up and get your blood moving',
    why: 'A few easy moves to wake up your back, hips and heart before the day starts.',
    icon: 'weather-sunny',
    level: 1,
    focus: ['mobility', 'cardio'],
    steps: [s('sidebend', 8), s('shrug', 10), s('sumosquat', 10), s('jack', 20)],
  },
  {
    id: 's-study',
    title: 'Study-break energizer',
    tagline: 'Two minutes to beat the slump',
    why: 'Short bursts of movement boost focus. Get your heart up, then open your shoulders.',
    icon: 'lightning-bolt-outline',
    level: 1,
    focus: ['cardio', 'posture'],
    desk: true,
    steps: [s('highknees', 20), s('sidebend', 8), s('shrug', 10)],
  },
  {
    id: 's-full',
    title: 'Beginner full body',
    tagline: 'Every major muscle, no equipment',
    why: 'Legs, chest, glutes and core in one short circuit. Perfect for your first weeks.',
    icon: 'human',
    level: 1,
    focus: ['strength', 'core'],
    steps: [s('squat', 10), s('kneepushup', 6), s('bridge', 10), s('plank', 20), s('jack', 20)],
  },
  {
    id: 's-legs',
    title: 'Lower body builder',
    tagline: 'Stronger legs and glutes',
    why: 'Squats, side lunges and a wall sit build the legs that carry you all day.',
    icon: 'human-handsdown',
    level: 2,
    focus: ['strength'],
    steps: [s('squat', 12), s('sumosquat', 12), s('sidelunge', 10), s('wallsit', 30), s('bridge', 12)],
  },
  {
    id: 's-upper',
    title: 'Upper body & posture',
    tagline: 'Arms, chest and a proud upper back',
    why: 'Pushing moves for strength, balanced with Y raises so your shoulders stay back.',
    icon: 'arm-flex-outline',
    level: 2,
    focus: ['strength', 'posture'],
    steps: [s('kneepushup', 8), s('press', 10), s('dip', 8), s('curl', 12), s('yraise', 10)],
  },
  {
    id: 's-core',
    title: 'Core builder',
    tagline: 'A strong middle that protects your back',
    why: 'Front plank, side planks and bridges train every side of your core.',
    icon: 'shield-half-full',
    level: 2,
    focus: ['core', 'strength'],
    steps: [s('plank', 30), s('sideplank', 20, 2), s('bridge', 12), s('climber', 16)],
  },
  {
    id: 's-cardio',
    title: 'Cardio burst',
    tagline: 'Short, sweaty and fun',
    why: 'Intervals of jumping jacks, high knees and climbers get your heart rate up fast.',
    icon: 'heart-pulse',
    level: 3,
    focus: ['cardio'],
    steps: [s('jack', 30), s('highknees', 20), s('climber', 16), s('jack', 30)],
  },
  {
    id: 's-back',
    title: 'Back-friendly strength',
    tagline: 'Glutes and core for a happier lower back',
    why: 'Strong glutes and a steady core take load off your lower back.',
    icon: 'human-handsup',
    level: 1,
    focus: ['pain', 'core', 'mobility'],
    steps: [s('bridge', 12), s('sidebend', 10), s('plank', 20), s('bridge', 10)],
  },
  {
    id: 's-gentle',
    title: 'Joint-friendly strength',
    tagline: 'No jumping, no kneeling, no floor push-ups',
    why: 'Strength work that is easy on knees and wrists.',
    icon: 'leaf',
    level: 1,
    focus: ['strength', 'posture'],
    steps: [s('bridge', 12), s('press', 10), s('curl', 12), s('yraise', 10), s('shrug', 10)],
  },
  {
    id: 's-evening',
    title: 'Evening wind-down',
    tagline: 'Release the day’s tension',
    why: 'Slow stretches for the neck, sides and hips to help you relax before bed.',
    icon: 'weather-night',
    level: 1,
    focus: ['mobility', 'pain'],
    steps: [s('neckstretch', 30, 2), s('sidebend', 10), s('chintuck', 20), s('bridge', 10)],
  },
];

export const sessionById = (id: string): Session | undefined => SESSIONS.find((x) => x.id === id);

export const sessionMinutes = (x: Session): number => estimateMinutes(x.steps);

/** Joints the session loads, from its exercises. */
export function sessionStress(x: Session): string[] {
  return [...new Set(x.steps.flatMap((st) => exerciseById(st.exerciseId).stress ?? []))];
}

/** Case-insensitive match on title, tagline, focus and exercise names / muscles. */
export function matchesQuery(x: Session, q: string): boolean {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  const hay = [x.title, x.tagline, ...x.focus, ...x.steps.map((st) => `${exerciseById(st.exerciseId).name} ${exerciseById(st.exerciseId).muscles ?? ''}`)]
    .join(' ')
    .toLowerCase();
  return t.split(/\s+/).every((w) => hay.includes(w));
}
