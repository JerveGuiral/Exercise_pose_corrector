/**
 * Cloud sync rules. The phone stays the source of truth and the app works fully offline;
 * sessions are merged by id in both directions. Pure TypeScript, unit tested in Node.
 */
import type { SessionRecord } from './models';

export const MAX_LOCAL_SESSIONS = 200;

/** Database row for public.sessions (summaries only, no keypoints or video). */
export type SessionRow = {
  user_id: string;
  id: string;
  date: string;
  exercise_id: string;
  exercise_name: string;
  score: number | null;
  amount: number;
  duration_ms: number;
  sets: number;
  clean_reps: number;
  top_faults: string[];
  rep_scores: number[];
  tally: Record<string, number>;
};

export const cleanRepsOf = (r: Pick<SessionRecord, 'repScores'>) => (r.repScores ?? []).filter((s) => s >= 85).length;

export function toRow(r: SessionRecord, userId: string): SessionRow {
  return {
    user_id: userId,
    id: r.id,
    date: r.date,
    exercise_id: r.exerciseId,
    exercise_name: r.exerciseName,
    score: r.score,
    amount: Math.round(r.amount),
    duration_ms: Math.round(r.durationMs),
    sets: r.sets,
    clean_reps: cleanRepsOf(r),
    top_faults: r.topFaults ?? [],
    rep_scores: (r.repScores ?? []).map(Math.round),
    tally: r.tally ?? {},
  };
}

export function fromRow(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    date: new Date(row.date).toISOString(),
    exerciseId: row.exercise_id,
    exerciseName: row.exercise_name,
    score: row.score,
    amount: row.amount,
    durationMs: row.duration_ms,
    sets: row.sets,
    topFaults: row.top_faults ?? [],
    repScores: row.rep_scores ?? [],
    tally: row.tally ?? {},
  };
}

export type SyncPlan = {
  /** Local sessions the cloud doesn't have yet. */
  upload: SessionRecord[];
  /** Merged history to keep on the phone, newest first. */
  merged: SessionRecord[];
  /** How many sessions came down from the cloud. */
  downloaded: number;
};

/** Union by id; the local copy wins if both have it. */
export function planSync(local: SessionRecord[], remote: SessionRecord[]): SyncPlan {
  const localIds = new Set(local.map((r) => r.id));
  const remoteIds = new Set(remote.map((r) => r.id));
  const upload = local.filter((r) => !remoteIds.has(r.id));
  const fromCloud = remote.filter((r) => !localIds.has(r.id));
  const merged = [...local, ...fromCloud].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_LOCAL_SESSIONS);
  return { upload, merged, downloaded: fromCloud.length };
}

/** Invite codes are 6 characters with no look-alikes; accept lower case and spaces. */
export function normalizeCode(input: string): string | null {
  const c = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{6}$/.test(c) ? c : null;
}

export function isValidEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
}
