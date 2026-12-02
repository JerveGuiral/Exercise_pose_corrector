/**
 * Turns the first-run quiz into a plan that fits the person: their goals, how much they sit,
 * fitness level, time per session, days per week and any joints to go easy on.
 * Every answer changes something visible (research on fitness onboarding: questions that don't
 * change the plan feel like a chore). Pure TypeScript, unit tested.
 */
import { EXERCISES, type Exercise, type Stress } from './exercises';
import type { FitnessGoal, WorkoutSettings } from './models';
import { templateById } from './plans';
import { type Focus, SESSIONS, type Session, sessionMinutes } from './sessions';
import { EXERCISE_CATEGORY } from '../theme';

export type Sitting = 'low' | 'mid' | 'high';
export type Minutes = 5 | 10 | 20;

export type Prefs = {
  /** In the order picked; the first is the main goal. */
  goals: Focus[];
  sitting: Sitting;
  level: 1 | 2 | 3;
  minutes: Minutes;
  days: number;
  avoid: Stress[];
};

export const DEFAULT_PREFS: Prefs = { goals: ['posture'], sitting: 'mid', level: 1, minutes: 10, days: 3, avoid: [] };

export const GOAL_OPTIONS: ReadonlyArray<{ id: Focus; title: string; sub: string; icon: string }> = [
  { id: 'posture', title: 'Fix my posture', sub: 'Stop slouching at the desk', icon: 'human-handsup' },
  { id: 'pain', title: 'Ease neck & shoulder tension', sub: 'Gentle relief for stiffness', icon: 'head-heart-outline' },
  { id: 'strength', title: 'Get stronger', sub: 'Bodyweight strength at home', icon: 'arm-flex' },
  { id: 'core', title: 'Stronger core', sub: 'Abs and a steady back', icon: 'shield-half-full' },
  { id: 'cardio', title: 'Boost my energy', sub: 'Cardio that gets your heart going', icon: 'heart-pulse' },
  { id: 'mobility', title: 'Move better', sub: 'Loosen tight hips, sides and back', icon: 'yoga' },
];

export const SITTING_OPTIONS: ReadonlyArray<{ id: Sitting; title: string; sub: string; icon: string }> = [
  { id: 'low', title: 'Under 4 hours', sub: 'I’m on my feet a lot', icon: 'walk' },
  { id: 'mid', title: '4 to 8 hours', sub: 'A normal school or work day', icon: 'chair-rolling' },
  { id: 'high', title: 'More than 8 hours', sub: 'Desk, screens, gaming…', icon: 'laptop' },
];

export const LEVEL_OPTIONS: ReadonlyArray<{ id: 1 | 2 | 3; title: string; sub: string; icon: string }> = [
  { id: 1, title: 'Just starting', sub: 'Little or no exercise lately', icon: 'sprout' },
  { id: 2, title: 'Somewhat active', sub: 'I move a few times a week', icon: 'run' },
  { id: 3, title: 'Very active', sub: 'I train regularly', icon: 'fire' },
];

export const MINUTE_OPTIONS: ReadonlyArray<{ id: Minutes; title: string; sub: string }> = [
  { id: 5, title: '5 min', sub: 'Quick' },
  { id: 10, title: '10 min', sub: 'Balanced' },
  { id: 20, title: '20 min', sub: 'Full' },
];

export const AVOID_OPTIONS: ReadonlyArray<{ id: Stress; title: string; sub: string; icon: string }> = [
  { id: 'knees', title: 'Knees', sub: 'Skip jumping and deep lunges', icon: 'human-male' },
  { id: 'wrists', title: 'Wrists', sub: 'Fewer moves on your hands', icon: 'hand-back-left-outline' },
  { id: 'shoulders', title: 'Shoulders', sub: 'Less overhead and dip work', icon: 'arm-flex-outline' },
];

/** Exercises that serve each goal best. */
const GOAL_MOVES: Record<Focus, string[]> = {
  posture: ['posture', 'chintuck', 'yraise', 'shrug', 'plank', 'bridge'],
  pain: ['neckstretch', 'chintuck', 'shrug', 'yraise', 'sidebend'],
  strength: ['squat', 'kneepushup', 'pushup', 'sumosquat', 'lunge', 'press', 'dip', 'curl', 'wallsit', 'sidelunge'],
  core: ['plank', 'sideplank', 'bridge', 'climber'],
  cardio: ['jack', 'highknees', 'climber', 'sumosquat'],
  mobility: ['sidebend', 'neckstretch', 'sidelunge', 'bridge', 'yraise'],
};

const avoids = (e: Pick<Exercise, 'stress'>, avoid: Stress[]) => (e.stress ?? []).some((x) => avoid.includes(x));

/** The app's single profile goal (used by older parts of the app) from the quiz goals. */
export function profileGoal(p: Prefs): FitnessGoal {
  const g = new Set(p.goals);
  const posture = g.has('posture') || g.has('pain');
  const fit = g.has('strength') || g.has('cardio');
  if (posture && fit) return 'active';
  if (posture) return 'posture';
  if (g.has('strength')) return 'strength';
  if (g.has('cardio')) return 'active';
  return 'flexibility';
}

/** Exercises ranked for this person; moves that load a joint they want to protect are left out. */
export function rankExercises(p: Prefs): Exercise[] {
  const score = (e: Exercise) => {
    let sc = 0;
    p.goals.forEach((g, i) => {
      const at = GOAL_MOVES[g].indexOf(e.id);
      if (at >= 0) sc += (10 - Math.min(at, 6)) * (i === 0 ? 2 : 1);
    });
    if (p.sitting === 'high' && EXERCISE_CATEGORY[e.id] === 'posture') sc += 4;
    const lvl = e.level ?? 1;
    if (lvl > p.level) sc -= 6 * (lvl - p.level);
    return sc;
  };
  return EXERCISES.filter((e) => !avoids(e, p.avoid))
    .map((e, i) => ({ e, sc: score(e), i }))
    .sort((a, b) => b.sc - a.sc || a.i - b.i)
    .map((x) => x.e);
}

/** Top picks shown with a "For you" badge. */
export const forYouIds = (p: Prefs, n = 6): string[] => rankExercises(p).slice(0, n).map((e) => e.id);

/** Sessions ranked for this person: goal match, fits their time and level, safe for their joints. */
export function rankSessions(p: Prefs): Session[] {
  const score = (x: Session) => {
    let sc = 0;
    p.goals.forEach((g, i) => {
      const at = x.focus.indexOf(g);
      if (at >= 0) sc += (at === 0 ? 6 : 3) * (i === 0 ? 2 : 1);
    });
    if (p.sitting === 'high' && x.desk) sc += 4;
    if (x.level > p.level) sc -= 5 * (x.level - p.level);
    const min = sessionMinutes(x);
    if (min > p.minutes + 3) sc -= 3;
    return sc;
  };
  const safe = (x: Session) => !x.steps.some((st) => avoids(EXERCISES.find((e) => e.id === st.exerciseId) ?? {}, p.avoid));
  return SESSIONS.map((x, i) => ({ x, sc: score(x) - (safe(x) ? 0 : 100), i }))
    .sort((a, b) => b.sc - a.sc || a.i - b.i)
    .map((r) => r.x);
}

/** Which 4-week plan to start. */
export function planFor(p: Prefs): string {
  const main = p.goals[0] ?? 'posture';
  const g = new Set(p.goals);
  const joints = p.avoid.includes('knees') || p.avoid.includes('wrists');
  if (main === 'pain' || main === 'mobility') return 'neck';
  if (main === 'posture') {
    if (joints) return g.has('strength') ? 'gentle' : 'neck';
    return g.has('strength') || g.has('cardio') ? 'balanced' : 'desk';
  }
  if (main === 'strength') return joints ? 'gentle' : g.has('posture') ? 'balanced' : 'strength';
  if (main === 'core') return p.avoid.includes('wrists') || p.avoid.includes('shoulders') ? 'gentle' : 'core';
  return p.avoid.includes('knees') ? 'gentle' : 'cardio';
}

/** Starting targets from fitness level; sets from time per session. */
export function targetsFor(p: Prefs): Pick<WorkoutSettings, 'targetReps' | 'holdSeconds' | 'sets' | 'restSeconds'> {
  const byLevel = { 1: { targetReps: 8, holdSeconds: 20 }, 2: { targetReps: 10, holdSeconds: 30 }, 3: { targetReps: 15, holdSeconds: 45 } }[p.level];
  const sets = p.minutes === 5 ? 1 : p.minutes === 10 ? 2 : 3;
  return { ...byLevel, sets, restSeconds: p.level === 1 ? 45 : p.level === 2 ? 40 : 30 };
}

/** Sets per exercise inside plan sessions. */
export const planSetsFor = (p: Prefs): number => (p.minutes === 20 ? 2 : 1);

/** Short "because you said X, I did Y" lines for the plan reveal. */
export function reasons(p: Prefs): { icon: string; text: string }[] {
  const out: { icon: string; text: string }[] = [];
  const plan = templateById(planFor(p));
  out.push({ icon: plan.icon, text: `${plan.title} plan, ${Math.min(p.days, plan.perWeek)} sessions a week to start` });
  const t = targetsFor(p);
  out.push({ icon: 'target', text: `${t.targetReps} reps or ${t.holdSeconds} s holds, ${t.sets} set${t.sets > 1 ? 's' : ''} each (${LEVEL_OPTIONS[p.level - 1].title.toLowerCase()})` });
  if (p.sitting === 'high') out.push({ icon: 'chair-rolling', text: 'Desk breaks and hourly posture nudges, because you sit a lot' });
  else if (p.sitting === 'mid') out.push({ icon: 'chair-rolling', text: 'A posture check each day to balance out sitting' });
  if (p.avoid.length) out.push({ icon: 'shield-check-outline', text: `Going easy on your ${listJoin(p.avoid)}: I’ve left out moves that load them` });
  out.push({ icon: 'calendar-check', text: `Weekly goal: ${p.days} active days` });
  return out;
}

function listJoin(a: string[]): string {
  return a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
}

/** Quiz answers for people who onboarded before the quiz existed (derived from their old goal). */
export function prefsFromProfile(p: { prefs?: Prefs; goal: FitnessGoal; weeklyGoal: number }): Prefs {
  if (p.prefs) return p.prefs;
  const goals: Focus[] =
    p.goal === 'strength' ? ['strength'] : p.goal === 'active' ? ['posture', 'strength'] : p.goal === 'flexibility' ? ['mobility', 'core'] : ['posture'];
  return { ...DEFAULT_PREFS, goals, days: p.weeklyGoal };
}
