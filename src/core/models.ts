export type WorkoutSettings = {
  targetReps: number;
  holdSeconds: number;
  monitorMinutes: number;
  sets: number;
  restSeconds: number;
  voice: boolean;
  haptics: boolean;
  showAngles: boolean;
};

export const DEFAULT_SETTINGS: WorkoutSettings = {
  targetReps: 10,
  holdSeconds: 30,
  monitorMinutes: 15,
  sets: 3,
  restSeconds: 45,
  voice: true,
  haptics: true,
  showAngles: true,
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
};

export type FitnessGoal = 'posture' | 'strength' | 'active' | 'flexibility';
export type AvatarStyle = 'teal' | 'coral' | 'sky' | 'amber';

export type UserProfile = {
  name: string;
  age: number | null;
  heightCm: number;
  weightKg: number;
  goal: FitnessGoal;
  avatar: AvatarStyle;
};

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Alex',
  age: null,
  heightCm: 170,
  weightKg: 65,
  goal: 'posture',
  avatar: 'teal',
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

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
