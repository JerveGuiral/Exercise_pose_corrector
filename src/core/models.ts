import type { Prefs } from './personalize';
import type { TalkLevel } from './talk';
import type { Look } from './wardrobe';

export type WorkoutSettings = {
  targetReps: number;
  holdSeconds: number;
  monitorMinutes: number;
  sets: number;
  restSeconds: number;
  voice: boolean;
  haptics: boolean;
  showAngles: boolean;
  /** Raise both hands to start / pause without touching the phone. */
  gestures: boolean;
  /** Start the countdown automatically once you're in position and still. */
  autoStart: boolean;
  /** How much Pip talks during workouts (see core/talk.ts); default 'normal'. */
  coachTalk?: TalkLevel;
  /** Voice commands ("start", "pause"…) during workouts; off by default (uses the microphone). */
  voiceCommands?: boolean;
  /** Colour theme; 'system' follows the phone. */
  theme?: 'system' | 'light' | 'dark';
  /** Less animation; 'system' follows the phone's accessibility setting. */
  reduceMotion?: 'system' | 'on' | 'off';
  /** Optional per-exercise overrides of the global targets. */
  perExercise?: Record<string, ExerciseTargets>;
};

export type ExerciseTargets = { targetReps?: number; holdSeconds?: number; sets?: number };

/** Global settings with this exercise's own targets applied on top. */
export function resolveSettings(s: WorkoutSettings, exerciseId: string): WorkoutSettings {
  const o = s.perExercise?.[exerciseId];
  return o ? { ...s, ...o } : s;
}

/** Returns new settings with one exercise's targets changed. */
export function withExerciseTargets(s: WorkoutSettings, exerciseId: string, patch: ExerciseTargets): WorkoutSettings {
  const cur = s.perExercise?.[exerciseId] ?? {};
  return { ...s, perExercise: { ...(s.perExercise ?? {}), [exerciseId]: { ...cur, ...patch } } };
}

export const DEFAULT_SETTINGS: WorkoutSettings = {
  targetReps: 10,
  holdSeconds: 30,
  monitorMinutes: 15,
  sets: 3,
  restSeconds: 45,
  voice: true,
  haptics: true,
  showAngles: true,
  gestures: true,
  autoStart: true,
};

/** One finished session, stored in history. */
export type SessionRecord = {
  id: string;
  date: string; // ISO
  exerciseId: string;
  exerciseName: string;
  /** 0..100 form score, or null when nothing was scored. */
  score: number | null;
  /** Reps for rep exercises; seconds held for plank; seconds tracked for posture. */
  amount: number;
  durationMs: number;
  sets: number;
  topFaults: string[];
  /** Per-rep scores and fault counts, for the summary screen. */
  repScores: number[];
  tally: Record<string, number>;
  /** Reps counted without a score because tracking was unclear. */
  unscored?: number;
};

export type FitnessGoal = 'posture' | 'strength' | 'active' | 'flexibility';
/** The first four are free; the rest are unlocked by gifts (core/rewards.ts). */
export type AvatarStyle = 'teal' | 'coral' | 'sky' | 'amber' | 'grape' | 'midnight' | 'gold' | 'lime' | 'rose';

export type UserProfile = {
  name: string;
  age: number | null;
  heightCm: number;
  weightKg: number;
  goal: FitnessGoal;
  avatar: AvatarStyle;
  /** Active days per week the user aims for. */
  weeklyGoal: number;
  /** Answers from the first-run quiz (goals, level, time, joints to protect). */
  prefs?: Prefs;
  /** Pip's outfit chosen in the wardrobe (unset = wear everything unlocked). */
  look?: Look;
};

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  age: null,
  heightCm: 170,
  weightKg: 65,
  goal: 'posture',
  avatar: 'teal',
  weeklyGoal: 4,
};

export function computeBmi(heightCm: number, weightKg: number): { value: number; category: string; tone: 'info' | 'good' | 'warn' | 'bad' } | null {
  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg) || heightCm <= 40 || weightKg <= 10) return null;
  const m = heightCm / 100;
  const value = Math.round((weightKg / (m * m)) * 10) / 10;
  if (value < 18.5) return { value, category: 'Underweight', tone: 'warn' };
  if (value < 25) return { value, category: 'Healthy weight', tone: 'good' };
  if (value < 30) return { value, category: 'Overweight', tone: 'warn' };
  return { value, category: 'Obesity', tone: 'bad' };
}

/** First name for greetings, or a friendly fallback. */
export const displayName = (p: UserProfile): string => p.name.trim() || 'there';

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
