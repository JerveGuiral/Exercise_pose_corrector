/**
 * 4-week plans that only step up when your form is good.
 * Each exercise has a level. Two sessions in a row scoring 85+ → level up (more reps / longer holds).
 * A score under 70 → level down, so you rebuild form before adding volume.
 * Pure TypeScript, unit tested in Node.
 */
import { exerciseById } from './exercises';
import type { FitnessGoal } from './models';
import type { RoutineStep } from './routines';

export type PlanStep = { exerciseId: string; base: number };
export type PlanTemplate = {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  weeks: number;
  perWeek: number;
  /** Sessions rotate in this order. */
  sessions: { title: string; steps: PlanStep[] }[];
};

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: 'desk',
    title: 'Desk Reset',
    subtitle: 'For students and office workers. Undo the hunch in 10 minutes a day.',
    icon: 'chair-rolling',
    weeks: 4,
    perWeek: 3,
    sessions: [
      { title: 'Neck & upper back', steps: [{ exerciseId: 'chintuck', base: 20 }, { exerciseId: 'yraise', base: 8 }, { exerciseId: 'press', base: 8 }] },
      { title: 'Core & posture', steps: [{ exerciseId: 'yraise', base: 8 }, { exerciseId: 'plank', base: 20 }, { exerciseId: 'squat', base: 8 }] },
      { title: 'Full reset', steps: [{ exerciseId: 'chintuck', base: 20 }, { exerciseId: 'pushup', base: 5 }, { exerciseId: 'plank', base: 20 }] },
    ],
  },
  {
    id: 'strength',
    title: 'Beginner Strength',
    subtitle: 'Bodyweight basics with perfect form. Reps grow only when your form is clean.',
    icon: 'arm-flex',
    weeks: 4,
    perWeek: 3,
    sessions: [
      { title: 'Lower body', steps: [{ exerciseId: 'squat', base: 10 }, { exerciseId: 'lunge', base: 8 }, { exerciseId: 'plank', base: 20 }] },
      { title: 'Upper body', steps: [{ exerciseId: 'pushup', base: 6 }, { exerciseId: 'press', base: 10 }, { exerciseId: 'curl', base: 10 }] },
      { title: 'Full body', steps: [{ exerciseId: 'squat', base: 10 }, { exerciseId: 'pushup', base: 6 }, { exerciseId: 'jack', base: 20 }] },
    ],
  },
  {
    id: 'balanced',
    title: 'Balanced',
    subtitle: 'Better posture and real strength, mixed through the week.',
    icon: 'scale-balance',
    weeks: 4,
    perWeek: 3,
    sessions: [
      { title: 'Posture & legs', steps: [{ exerciseId: 'chintuck', base: 20 }, { exerciseId: 'squat', base: 10 }, { exerciseId: 'yraise', base: 8 }] },
      { title: 'Push & core', steps: [{ exerciseId: 'pushup', base: 6 }, { exerciseId: 'plank', base: 20 }, { exerciseId: 'yraise', base: 8 }] },
      { title: 'Move & reset', steps: [{ exerciseId: 'jack', base: 20 }, { exerciseId: 'lunge', base: 8 }, { exerciseId: 'chintuck', base: 20 }] },
    ],
  },
];

export const templateById = (id: string): PlanTemplate => PLAN_TEMPLATES.find((t) => t.id === id) ?? PLAN_TEMPLATES[0];

export function recommendedTemplate(goal: FitnessGoal): PlanTemplate {
  return templateById(goal === 'strength' ? 'strength' : goal === 'posture' ? 'desk' : 'balanced');
}

export type PlanState = {
  templateId: string;
  startedAt: string;
  /** Sessions completed. */
  done: number;
  /** Per-exercise level (0 = starting targets). */
  levels: Record<string, number>;
  /** Recent form scores per exercise since the last level change, newest last. */
  recent: Record<string, number[]>;
};

export function startPlan(templateId: string, now: Date = new Date()): PlanState {
  return { templateId, startedAt: now.toISOString(), done: 0, levels: {}, recent: {} };
}

export const totalSessions = (t: PlanTemplate) => t.weeks * t.perWeek;

/** Reps (or hold seconds) at a level: +2 reps or +5 s per level, never below 3. */
export function targetFor(exerciseId: string, base: number, level: number): number {
  const kind = exerciseById(exerciseId).kind;
  return Math.max(3, base + level * (kind === 'hold' ? 5 : 2));
}

export type PlannedSession = { index: number; week: number; dayInWeek: number; title: string; steps: RoutineStep[] };

export function nextSession(state: PlanState): PlannedSession | null {
  const t = templateById(state.templateId);
  if (state.done >= totalSessions(t)) return null;
  const s = t.sessions[state.done % t.sessions.length];
  return {
    index: state.done,
    week: Math.floor(state.done / t.perWeek) + 1,
    dayInWeek: (state.done % t.perWeek) + 1,
    title: s.title,
    steps: s.steps.map((st) => {
      const n = targetFor(st.exerciseId, st.base, state.levels[st.exerciseId] ?? 0);
      return exerciseById(st.exerciseId).kind === 'hold' ? { exerciseId: st.exerciseId, holdSeconds: n } : { exerciseId: st.exerciseId, targetReps: n };
    }),
  };
}

export const LEVEL_UP_SCORE = 85;
export const LEVEL_DOWN_SCORE = 70;

export type LevelChange = 'up' | 'down' | null;

/** Feeds one exercise's form score into the plan. */
export function applyScore(state: PlanState, exerciseId: string, score: number | null): { state: PlanState; change: LevelChange } {
  if (score == null) return { state, change: null };
  const level = state.levels[exerciseId] ?? 0;
  const recent = [...(state.recent[exerciseId] ?? []), score].slice(-2);
  let next = level;
  let change: LevelChange = null;
  let keep = recent;
  if (score < LEVEL_DOWN_SCORE) {
    next = Math.max(0, level - 1);
    change = next < level ? 'down' : null;
    keep = [];
  } else if (recent.length === 2 && recent.every((s) => s >= LEVEL_UP_SCORE)) {
    next = level + 1;
    change = 'up';
    keep = [];
  }
  return {
    state: { ...state, levels: { ...state.levels, [exerciseId]: next }, recent: { ...state.recent, [exerciseId]: keep } },
    change,
  };
}

export function completeSession(state: PlanState): PlanState {
  return { ...state, done: state.done + 1 };
}
