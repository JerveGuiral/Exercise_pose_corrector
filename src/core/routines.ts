/**
 * Short multi-exercise routines, run back to back on the camera.
 * The "Fix my posture" loop turns what a posture check found into a ~3-minute corrective routine.
 * Pure TypeScript, unit tested in Node.
 */
import { exerciseById } from './exercises';
import type { SessionRecord, WorkoutSettings } from './models';

export type RoutineStep = { exerciseId: string; targetReps?: number; holdSeconds?: number; sets?: number };
export type Routine = { id: string; title: string; why: string; steps: RoutineStep[] };

export const ROUTINES: Record<string, Routine> = {
  head: {
    id: 'head',
    title: 'Fix forward head',
    why: 'Your head drifted forward. Chin tucks retrain your neck, and Y raises open your upper back.',
    steps: [
      { exerciseId: 'chintuck', holdSeconds: 20, sets: 2 },
      { exerciseId: 'yraise', targetReps: 8 },
    ],
  },
  slouch: {
    id: 'slouch',
    title: 'Fix slouching',
    why: 'You slouched. Y raises wake up the muscles between your shoulder blades, and a plank builds the core that holds you upright.',
    steps: [
      { exerciseId: 'yraise', targetReps: 10 },
      { exerciseId: 'plank', holdSeconds: 20 },
    ],
  },
  tilt: {
    id: 'tilt',
    title: 'Level your shoulders',
    why: 'Your shoulders or head tilted. Even Y raises balance both sides, then a chin tuck resets your neck.',
    steps: [
      { exerciseId: 'yraise', targetReps: 10 },
      { exerciseId: 'chintuck', holdSeconds: 20 },
    ],
  },
  general: {
    id: 'general',
    title: 'Posture reset',
    why: 'A quick all-round reset for neck, upper back and core.',
    steps: [
      { exerciseId: 'chintuck', holdSeconds: 20 },
      { exerciseId: 'yraise', targetReps: 8 },
      { exerciseId: 'plank', holdSeconds: 20 },
    ],
  },
  break: {
    id: 'break',
    title: '2-minute desk break',
    why: 'Undo the desk hunch before your next focus block.',
    steps: [
      { exerciseId: 'chintuck', holdSeconds: 20 },
      { exerciseId: 'yraise', targetReps: 8 },
    ],
  },
};

const FAULT_TO_ROUTINE: Record<string, string> = { head: 'head', slouch: 'slouch', tilt: 'tilt', headtilt: 'tilt' };

/** Picks the corrective routine for a posture session's most frequent fault. */
export function fixRoutineFor(record: Pick<SessionRecord, 'tally'>): Routine {
  const top = Object.entries(record.tally ?? {})
    .filter(([id, n]) => n > 0 && FAULT_TO_ROUTINE[id])
    .sort((a, b) => b[1] - a[1])[0];
  return ROUTINES[top ? FAULT_TO_ROUTINE[top[0]] : 'general'];
}

/** Settings for one routine step: its own targets, one set by default, short rest. */
export function stepSettings(base: WorkoutSettings, step: RoutineStep): WorkoutSettings {
  return {
    ...base,
    targetReps: step.targetReps ?? base.targetReps,
    holdSeconds: step.holdSeconds ?? base.holdSeconds,
    sets: step.sets ?? 1,
    restSeconds: Math.min(base.restSeconds, 20),
  };
}

/** Rough duration in minutes, including setup between exercises. */
export function estimateMinutes(steps: RoutineStep[]): number {
  let sec = 0;
  for (const s of steps) {
    const sets = s.sets ?? 1;
    const kind = exerciseById(s.exerciseId).kind;
    sec += kind === 'hold' ? (s.holdSeconds ?? 30) * sets : (s.targetReps ?? 10) * 3 * sets;
    sec += 20 * sets; // setup and rest
  }
  return Math.max(1, Math.round(sec / 60));
}

export function describeStep(s: RoutineStep): string {
  const e = exerciseById(s.exerciseId);
  const sets = s.sets && s.sets > 1 ? `${s.sets} × ` : '';
  if (e.kind === 'hold') return `${sets}${s.holdSeconds ?? 30} s`;
  if (e.kind === 'monitor') return 'check';
  return `${sets}${s.targetReps ?? 10} reps`;
}
