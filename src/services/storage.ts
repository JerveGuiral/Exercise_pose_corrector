import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_PROFILE, DEFAULT_SETTINGS, type SessionRecord, type UserProfile, type WorkoutSettings } from '../core/models';
import type { RepClip } from '../core/engine';
import type { PlanState } from '../core/plans';
import type { ScanRecord } from '../core/postureScan';
import { DEFAULT_REMINDERS, type ReminderPrefs } from '../core/reminderPlan';

const SETTINGS_KEY = 'pc_settings';
const HISTORY_KEY = 'pc_history';
const PROFILE_KEY = 'pc_profile';
const ONBOARDED_KEY = 'pc_onboarded';
const REMINDERS_KEY = 'pc_reminders';
const MAX_HISTORY = 200;

export async function loadProfile(): Promise<UserProfile> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    return raw ? { ...DEFAULT_PROFILE, ...JSON.parse(raw) } : { ...DEFAULT_PROFILE };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export async function saveProfile(p: UserProfile): Promise<void> {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p));
}

/** Profiles saved before onboarding existed count as already onboarded. */
export async function loadOnboarded(): Promise<boolean> {
  try {
    const [flag, profile, history] = await Promise.all([
      AsyncStorage.getItem(ONBOARDED_KEY),
      AsyncStorage.getItem(PROFILE_KEY),
      AsyncStorage.getItem(HISTORY_KEY),
    ]);
    return flag === '1' || profile != null || history != null;
  } catch {
    return false;
  }
}

export async function saveOnboarded(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDED_KEY, '1');
}

export async function loadReminders(): Promise<ReminderPrefs> {
  try {
    const raw = await AsyncStorage.getItem(REMINDERS_KEY);
    return raw ? { ...DEFAULT_REMINDERS, ...JSON.parse(raw) } : { ...DEFAULT_REMINDERS };
  } catch {
    return { ...DEFAULT_REMINDERS };
  }
}

export async function saveReminders(r: ReminderPrefs): Promise<void> {
  await AsyncStorage.setItem(REMINDERS_KEY, JSON.stringify(r));
}

export async function loadSettings(): Promise<WorkoutSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(s: WorkoutSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export async function loadHistory(): Promise<SessionRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Saves a session and returns the history before and after it was added. */
export async function addSession(r: SessionRecord): Promise<{ before: SessionRecord[]; after: SessionRecord[] }> {
  const before = await loadHistory();
  const after = [r, ...before].slice(0, MAX_HISTORY);
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(after));
  return { before, after };
}

export async function clearHistory(): Promise<void> {
  const index: string[] = JSON.parse((await AsyncStorage.getItem('pc_replay_index')) ?? '[]');
  await AsyncStorage.multiRemove([HISTORY_KEY, 'pc_replay_index', ...index.map((id) => `pc_replay_${id}`)]);
}

// ---------------------------------------------------------------- plan

const PLAN_KEY = 'pc_plan';

export async function loadPlan(): Promise<PlanState | null> {
  try {
    const raw = await AsyncStorage.getItem(PLAN_KEY);
    return raw ? (JSON.parse(raw) as PlanState) : null;
  } catch {
    return null;
  }
}

export async function savePlan(p: PlanState | null): Promise<void> {
  if (p) await AsyncStorage.setItem(PLAN_KEY, JSON.stringify(p));
  else await AsyncStorage.removeItem(PLAN_KEY);
}

// ---------------------------------------------------------------- rep replays (skeleton only, never video)

const REPLAY_INDEX_KEY = 'pc_replay_index';
const MAX_REPLAYS = 30;

export type ReplayData = { best: RepClip | null; worst: RepClip | null; mirrored: boolean };

export async function saveReplay(sessionId: string, data: ReplayData): Promise<void> {
  if (!data.best && !data.worst) return;
  const index: string[] = JSON.parse((await AsyncStorage.getItem(REPLAY_INDEX_KEY)) ?? '[]');
  const next = [sessionId, ...index.filter((id) => id !== sessionId)];
  const drop = next.slice(MAX_REPLAYS);
  await AsyncStorage.setItem(`pc_replay_${sessionId}`, JSON.stringify(data));
  await AsyncStorage.setItem(REPLAY_INDEX_KEY, JSON.stringify(next.slice(0, MAX_REPLAYS)));
  if (drop.length) await AsyncStorage.multiRemove(drop.map((id) => `pc_replay_${id}`));
}

export async function loadReplay(sessionId: string): Promise<ReplayData | null> {
  try {
    const raw = await AsyncStorage.getItem(`pc_replay_${sessionId}`);
    return raw ? (JSON.parse(raw) as ReplayData) : null;
  } catch {
    return null;
  }
}

/** Overwrites local history (used after merging with the cloud). */
export async function replaceHistory(list: SessionRecord[]): Promise<void> {
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
}

// ---------------------------------------------------------------- posture scans

const SCANS_KEY = 'pc_scans';
const MAX_SCANS = 50;

/** Saved posture scans, newest first. */
export async function loadScans(): Promise<ScanRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(SCANS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function addScan(s: ScanRecord): Promise<ScanRecord[]> {
  const list = [s, ...(await loadScans())].slice(0, MAX_SCANS);
  await AsyncStorage.setItem(SCANS_KEY, JSON.stringify(list));
  return list;
}

/** Overwrites local scans (used after merging with the cloud). */
export async function replaceScans(list: ScanRecord[]): Promise<void> {
  await AsyncStorage.setItem(SCANS_KEY, JSON.stringify(list.slice(0, MAX_SCANS)));
}

// ---------------------------------------------------------------- one-time flags

/** Simple yes/no flags such as "seen the phone placement tips" (key is namespaced pc_flag_*). */
export async function loadFlag(name: string): Promise<boolean> {
  return (await AsyncStorage.getItem(`pc_flag_${name}`)) === '1';
}

export async function saveFlag(name: string): Promise<void> {
  await AsyncStorage.setItem(`pc_flag_${name}`, '1');
}

// ---------------------------------------------------------------- Learn feed

const READ_KEY = 'pc_read';

/** Ids of articles the user has opened. */
export async function loadReadArticles(): Promise<string[]> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(READ_KEY)) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function markArticleRead(id: string): Promise<void> {
  const list = await loadReadArticles();
  if (!list.includes(id)) await AsyncStorage.setItem(READ_KEY, JSON.stringify([...list, id]));
}

// ---------------------------------------------------------------- posture calibration

const BASELINE_KEY = 'pc_posture_baseline';

/**
 * The user's good-posture baseline (head height relative to shoulder width, front view), so they
 * don't have to calibrate every session. It depends on where the phone is, so it can be redone.
 */
export async function loadPostureBaseline(): Promise<number | undefined> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(BASELINE_KEY)) ?? 'null');
    return v && typeof v.ratio === 'number' && Number.isFinite(v.ratio) && v.ratio > 0 ? v.ratio : undefined;
  } catch {
    return undefined;
  }
}

export async function savePostureBaseline(ratio: number): Promise<void> {
  await AsyncStorage.setItem(BASELINE_KEY, JSON.stringify({ ratio, at: new Date().toISOString() }));
}
