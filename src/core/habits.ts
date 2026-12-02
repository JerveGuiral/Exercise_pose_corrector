/**
 * Habit maths: streaks, weekly goals, badges and the "Next up" recommendation.
 * Pure TypeScript computed from saved history, so it is unit tested in Node.
 */
import { EXERCISES, type Stress, exerciseById } from './exercises';
import type { FitnessGoal, SessionRecord } from './models';
import { fixRoutineFor } from './routines';

export const DAY_MS = 864e5;

/** Local midnight (ms) of the day containing `t`. */
export function startOfDay(t: number | Date): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Local midnight of the Monday of the week containing `t`. */
export function startOfWeek(t: number | Date): number {
  const d = new Date(startOfDay(t));
  const offset = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset).getTime();
}

/** Previous local midnight (DST-safe). */
function prevDay(dayStart: number): number {
  const d = new Date(dayStart);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime();
}

export function activeDays(history: SessionRecord[]): Set<number> {
  return new Set(history.map((r) => startOfDay(new Date(r.date))));
}

export type Streak = {
  /** Active days in the current streak. */
  days: number;
  /** True when something was done today. */
  todayDone: boolean;
  /** Missed days that a weekly freeze covered (local midnights). */
  frozen: number[];
  /** True when this week's freeze is still unused. */
  freezeAvailable: boolean;
};

/**
 * Consecutive active days ending today (or yesterday, if today isn't done yet).
 * Each Mon–Sun week has one "freeze": a single missed day inside a streak is forgiven.
 */
export function computeStreak(history: SessionRecord[], now: number = Date.now()): Streak {
  const active = activeDays(history);
  const today = startOfDay(now);
  const todayDone = active.has(today);
  const frozen: number[] = [];
  const usedWeeks = new Set<number>();
  let days = 0;
  let day = todayDone ? today : prevDay(today);

  for (let guard = 0; guard < 3660; guard++) {
    if (active.has(day)) {
      days++;
      day = prevDay(day);
      continue;
    }
    // A single missed day can be bridged if that week's freeze is unused and the streak continues before it.
    const week = startOfWeek(day);
    const before = prevDay(day);
    if (days > 0 && !usedWeeks.has(week) && active.has(before)) {
      usedWeeks.add(week);
      frozen.push(day);
      day = before;
      continue;
    }
    break;
  }
  return { days, todayDone, frozen, freezeAvailable: !usedWeeks.has(startOfWeek(today)) };
}

export type WeekProgress = { done: number; goal: number; days: boolean[] };

/** Distinct active days this week (Mon–Sun) against a days-per-week goal. */
export function weekProgress(history: SessionRecord[], goalDays: number, now: number = Date.now()): WeekProgress {
  const active = activeDays(history);
  const monday = new Date(startOfWeek(now));
  const days = Array.from({ length: 7 }, (_, i) =>
    active.has(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i).getTime()),
  );
  return { done: days.filter(Boolean).length, goal: goalDays, days };
}

// ---------------------------------------------------------------- badges

export type BadgeStats = {
  sessions: number;
  cleanReps: number;
  bestStreak: number;
  uprightMinutes: number;
  bestScore: number;
  exercisesTried: number;
};

export function badgeStats(history: SessionRecord[]): BadgeStats {
  let cleanReps = 0;
  let uprightSec = 0;
  let bestScore = 0;
  for (const r of history) {
    cleanReps += (r.repScores ?? []).filter((s) => s >= 85).length;
    if (exerciseById(r.exerciseId).kind === 'monitor' && r.score != null) uprightSec += (r.amount * r.score) / 100;
    if (r.score != null && (r.repScores?.length ?? 0) >= 3 && r.score > bestScore) bestScore = r.score;
  }
  return {
    sessions: history.length,
    cleanReps,
    bestStreak: longestStreak(history),
    uprightMinutes: Math.floor(uprightSec / 60),
    bestScore,
    exercisesTried: new Set(history.map((r) => r.exerciseId)).size,
  };
}

/** Longest run of consecutive active days (no freezes). */
export function longestStreak(history: SessionRecord[]): number {
  const days = [...activeDays(history)].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    run = prev != null && prevDay(d) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export type Badge = {
  id: string;
  title: string;
  description: string;
  icon: string;
  /** 0..1 progress toward earning it. */
  progress: (s: BadgeStats) => number;
};

const ratio = (v: number, target: number) => Math.min(1, v / target);

export const BADGES: readonly Badge[] = [
  { id: 'first', title: 'First step', description: 'Finish your first session', icon: 'shoe-print', progress: (s) => ratio(s.sessions, 1) },
  { id: 'clean10', title: 'Clean ten', description: '10 clean reps (score 85+)', icon: 'check-decagram', progress: (s) => ratio(s.cleanReps, 10) },
  { id: 'clean100', title: 'Form master', description: '100 clean reps', icon: 'medal', progress: (s) => ratio(s.cleanReps, 100) },
  { id: 'streak3', title: 'On a roll', description: '3-day streak', icon: 'fire', progress: (s) => ratio(s.bestStreak, 3) },
  { id: 'streak7', title: 'Week warrior', description: '7-day streak', icon: 'fire-circle', progress: (s) => ratio(s.bestStreak, 7) },
  { id: 'upright30', title: 'Posture pro', description: '30 min of upright sitting', icon: 'human-handsup', progress: (s) => ratio(s.uprightMinutes, 30) },
  { id: 'perfect', title: 'Textbook', description: 'Score 95+ on a set of 3+ reps', icon: 'star-circle', progress: (s) => ratio(s.bestScore, 95) },
  { id: 'explorer', title: 'Explorer', description: 'Try 5 different exercises', icon: 'compass-outline', progress: (s) => ratio(s.exercisesTried, 5) },
];

export const isEarned = (b: Badge, s: BadgeStats) => b.progress(s) >= 1;

/** Badges newly earned by adding `latest` to `before`. */
export function newlyEarned(before: SessionRecord[], latest: SessionRecord): Badge[] {
  const a = badgeStats(before);
  const b = badgeStats([latest, ...before]);
  return BADGES.filter((x) => !isEarned(x, a) && isEarned(x, b));
}

// ---------------------------------------------------------------- next up

/** `routine` is set when the suggestion is a multi-exercise routine (see core/routines). */
export type NextUp = { exerciseId: string; title: string; reason: string; routine?: string };

const STRENGTH_ROTATION = ['squat', 'pushup', 'bridge', 'lunge', 'plank', 'sumosquat', 'press', 'kneepushup', 'curl', 'jack', 'sideplank', 'dip'];
const POSTURE_SUPPORT = ['plank', 'yraise', 'bridge', 'press', 'pushup'];

/**
 * One clear recommendation so people never face a wall of choices.
 * - Posture-focused people check posture first each day, then do a supporting strength move.
 * - Strength-focused people rotate through the least-recently-done exercise.
 */
export function recommendNext(history: SessionRecord[], goal: FitnessGoal, now: number = Date.now(), avoid: Stress[] = []): NextUp {
  const ok = (id: string) => !(exerciseById(id).stress ?? []).some((x) => avoid.includes(x));
  const today = startOfDay(now);
  const todays = history.filter((r) => startOfDay(new Date(r.date)) === today);
  const lastDone = (id: string) => {
    const r = history.find((x) => x.exerciseId === id);
    return r ? new Date(r.date).getTime() : 0;
  };
  const leastRecent = (ids: string[]) =>
    ids.filter((id) => !todays.some((r) => r.exerciseId === id)).sort((a, b) => lastDone(a) - lastDone(b))[0] ?? ids[0];
  const name = (id: string) => exerciseById(id).name;

  if (history.length === 0) {
    return goal === 'strength'
      ? { exerciseId: ok('squat') ? 'squat' : 'bridge', title: ok('squat') ? 'Your first squats' : 'Your first glute bridges', reason: 'A great first move. I will count reps and check your depth.' }
      : { exerciseId: 'posture', title: 'Your first posture check', reason: 'Takes a minute. Sit as you normally do and I will show you how you are doing.' };
  }

  const postureToday = todays.find((r) => r.exerciseId === 'posture');
  const postureFirst = goal === 'posture' || goal === 'active' || goal === 'flexibility';

  if (postureFirst && !postureToday) {
    return { exerciseId: 'posture', title: 'Daily posture check', reason: 'Start the day by checking how you sit.' };
  }
  if (postureFirst && postureToday) {
    const slouchy = (postureToday.score ?? 100) < 80;
    const fixDone = todays.some((r) => r.exerciseId === 'chintuck' || r.exerciseId === 'yraise');
    if (slouchy && !fixDone) {
      const fix = fixRoutineFor(postureToday);
      return { exerciseId: fix.steps[0].exerciseId, title: fix.title, routine: fix.id, reason: `Your posture slipped today. ${fix.why}` };
    }
    const id = leastRecent(POSTURE_SUPPORT.filter(ok).length ? POSTURE_SUPPORT.filter(ok) : ['yraise']);
    return { exerciseId: id, title: name(id), reason: 'Posture done. Build the strength that keeps it that way.' };
  }
  const rotation = STRENGTH_ROTATION.filter((x) => EXERCISES.some((e) => e.id === x) && ok(x));
  const id = leastRecent(rotation.length ? rotation : ['bridge', 'press', 'curl']);
  const last = history.find((r) => r.exerciseId === id);
  return {
    exerciseId: id,
    title: name(id),
    reason: last?.score != null ? `Last time you scored ${last.score}. Let's beat it.` : 'Next in your rotation.',
  };
}
