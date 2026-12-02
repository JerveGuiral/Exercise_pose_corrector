/**
 * Optional online features: account (email code), backup & sync, and clean-rep challenges.
 * The app works fully offline without an account; everything here is best-effort.
 * Only session summaries are uploaded. Video and body keypoints never leave the phone.
 */
import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { type User, createClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config';
import type { SessionRecord, UserProfile, WorkoutSettings } from '../core/models';
import type { PlanState } from '../core/plans';
import type { ReminderPrefs } from '../core/reminderPlan';
import { type SessionRow, fromRow, planSync, toRow } from '../core/sync';
import type { ScanRecord } from '../core/postureScan';
import { loadHistory, loadPlan, loadScans, replaceHistory, replaceScans } from './storage';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener('change', (s) => {
  if (s === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

const LAST_SYNC_KEY = 'pc_last_sync';

// ---------------------------------------------------------------- auth

/** Current signed-in user, kept up to date. `undefined` while loading. */
export function useUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

/** Emails a 6-digit sign-in code (creates the account on first use). */
export async function sendCode(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
  if (error) throw new Error(friendly(error.message));
}

export async function verifyCode(email: string, code: string): Promise<User> {
  const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
  if (error || !data.user) throw new Error(friendly(error?.message ?? 'That code did not work'));
  return data.user;
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
  await AsyncStorage.removeItem(LAST_SYNC_KEY);
}

async function currentUser(): Promise<User | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

function friendly(msg: string): string {
  if (/rate limit|security purposes/i.test(msg)) return 'Please wait a minute before asking for another code.';
  if (/expired|invalid/i.test(msg)) return 'That code is wrong or expired. Request a new one.';
  if (/network|fetch/i.test(msg)) return 'No internet connection. Try again when you are online.';
  return msg;
}

// ---------------------------------------------------------------- sync

export type LocalData = { profile: UserProfile; settings: WorkoutSettings; reminders: ReminderPrefs };
export type Restored = { profile?: UserProfile; settings?: WorkoutSettings; reminders?: ReminderPrefs; plan?: PlanState | null };
export type SyncResult = { uploaded: number; downloaded: number; at: number; restored?: Restored };

export async function lastSyncAt(): Promise<number | null> {
  const v = await AsyncStorage.getItem(LAST_SYNC_KEY);
  return v ? Number(v) : null;
}

/**
 * Two-way sync. Sessions are merged by id. Settings/profile/plan are backed up from the phone,
 * except on a fresh install (no local history) where the cloud backup is restored instead.
 */
export async function syncNow(local: LocalData): Promise<SyncResult> {
  const user = await currentUser();
  if (!user) throw new Error('Sign in to sync');

  const history = await loadHistory();
  const freshInstall = history.length === 0;

  const { error: pErr } = await supabase
    .from('profiles')
    .upsert({ id: user.id, display_name: local.profile.name.trim().slice(0, 24), avatar: local.profile.avatar, updated_at: new Date().toISOString() });
  if (pErr) throw new Error(friendly(pErr.message));

  const { data: rows, error: sErr } = await supabase.from('sessions').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(500);
  if (sErr) throw new Error(friendly(sErr.message));
  const plan = planSync(history, ((rows ?? []) as SessionRow[]).map(fromRow));
  if (plan.upload.length) {
    const { error } = await supabase.from('sessions').upsert(plan.upload.map((r) => toRow(r, user.id)));
    if (error) throw new Error(friendly(error.message));
  }
  if (plan.downloaded) await replaceHistory(plan.merged);

  // Posture scans: scores and angles only (the body keypoints stay on the phone).
  // Best-effort: skipped quietly if the scans table hasn't been created yet.
  try {
    const localScans = await loadScans();
    const { data: remoteScans, error: scErr } = await supabase.from('scans').select('id, date, score, metrics').eq('user_id', user.id);
    if (!scErr) {
      const remoteIds = new Set((remoteScans ?? []).map((r: { id: string }) => r.id));
      const up = localScans.filter((x) => !remoteIds.has(x.id));
      if (up.length) await supabase.from('scans').upsert(up.map((x) => ({ user_id: user.id, id: x.id, date: x.date, score: x.score, metrics: x.metrics })));
      const localIds = new Set(localScans.map((x) => x.id));
      const down: ScanRecord[] = (remoteScans ?? [])
        .filter((r: { id: string }) => !localIds.has(r.id))
        .map((r: { id: string; date: string; score: number; metrics: ScanRecord['metrics'] }) => ({ id: r.id, date: r.date, score: r.score, metrics: r.metrics, front: null, side: null }));
      if (down.length) await replaceScans([...localScans, ...down].sort((a, b) => b.date.localeCompare(a.date)));
    }
  } catch {
    // keep the rest of the sync working
  }

  let restored: Restored | undefined;
  const { data: backup } = await supabase.from('backups').select('*').eq('user_id', user.id).maybeSingle();
  if (freshInstall && backup) {
    restored = {
      profile: backup.profile ?? undefined,
      settings: backup.settings ?? undefined,
      reminders: backup.reminders ?? undefined,
      plan: backup.plan ?? null,
    };
  } else {
    const { error } = await supabase.from('backups').upsert({
      user_id: user.id,
      profile: local.profile,
      settings: local.settings,
      reminders: local.reminders,
      plan: await loadPlan(),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(friendly(error.message));
  }

  const at = Date.now();
  await AsyncStorage.setItem(LAST_SYNC_KEY, String(at));
  return { uploaded: plan.upload.length, downloaded: plan.downloaded, at, restored };
}

/** Uploads one finished session right away (ignored when signed out or offline; the next sync catches up). */
export async function uploadSession(r: SessionRecord): Promise<void> {
  const user = await currentUser();
  if (!user) return;
  await supabase.from('sessions').upsert(toRow(r, user.id));
}

// ---------------------------------------------------------------- challenges

export type Challenge = { id: string; code: string; title: string; created_by: string; starts_at: string; ends_at: string };
export type LeaderRow = {
  user_id: string;
  display_name: string;
  avatar: string;
  clean_reps: number;
  sessions: number;
  avg_score: number | null;
  is_me: boolean;
};

export async function myChallenges(): Promise<Challenge[]> {
  const { data, error } = await supabase.from('challenges').select('*').order('ends_at', { ascending: false });
  if (error) throw new Error(friendly(error.message));
  return (data ?? []) as Challenge[];
}

export async function createChallenge(title: string): Promise<Challenge> {
  const { data, error } = await supabase.rpc('create_challenge', { p_title: title });
  if (error) throw new Error(friendly(error.message));
  return data as Challenge;
}

export async function joinChallenge(code: string): Promise<Challenge> {
  const { data, error } = await supabase.rpc('join_challenge', { p_code: code });
  if (error) throw new Error(friendly(error.message));
  return data as Challenge;
}

export async function leaveChallenge(id: string): Promise<void> {
  const user = await currentUser();
  if (!user) return;
  await supabase.from('challenge_members').delete().eq('challenge_id', id).eq('user_id', user.id);
}

export async function leaderboard(id: string): Promise<LeaderRow[]> {
  const { data, error } = await supabase.rpc('challenge_leaderboard', { cid: id });
  if (error) throw new Error(friendly(error.message));
  return ((data ?? []) as LeaderRow[]).map((r) => ({ ...r, clean_reps: Number(r.clean_reps), sessions: Number(r.sessions) }));
}
