/**
 * Sends tester feedback and crash reports to the Supabase `feedback` table (insert-only; read
 * them in the Supabase dashboard). Everything is queued on the phone first, so reports survive
 * being offline and crashes, and are sent on the next launch.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import app from '../../app.json';
import { type FeedbackKind, type Report, crashReport, enqueue } from '../core/feedback';
import { supabase } from './cloud';

const QUEUE_KEY = 'pc_feedback_queue';
export const APP_VERSION: string = app.expo.version;

/** Phone model and OS: enough to reproduce a bug, nothing personal. */
export function deviceInfo(): Report['context'] {
  const c = Platform.constants as unknown as Record<string, unknown>;
  return {
    os: Platform.OS,
    osVersion: String(Platform.Version),
    model: typeof c.Model === 'string' ? c.Model : null,
    brand: typeof c.Brand === 'string' ? c.Brand : typeof c.Manufacturer === 'string' ? c.Manufacturer : null,
  };
}

async function loadQueue(): Promise<Report[]> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const saveQueue = (q: Report[]) => AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(q));

async function add(r: Report): Promise<void> {
  await saveQueue(enqueue(await loadQueue(), r));
}

let flushing = false;
/** Sends queued reports. Keeps whatever couldn't be sent for next time. Returns how many were sent. */
export async function flushFeedback(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  try {
    const queue = await loadQueue();
    let sent = 0;
    for (const r of queue) {
      const { error } = await supabase.from('feedback').insert({
        kind: r.kind,
        message: r.message,
        rating: r.rating ?? null,
        app_version: r.app_version,
        context: { ...r.context, at: r.at },
      });
      if (error) break; // offline or not set up yet: try again later, in order
      sent++;
    }
    if (sent) await saveQueue((await loadQueue()).slice(sent));
    return sent;
  } catch {
    return 0;
  } finally {
    flushing = false;
  }
}

/**
 * Sends feedback from the feedback sheet. Resolves true when it reached the server, false when
 * it was saved to send later (offline).
 */
export async function sendFeedback(kind: Exclude<FeedbackKind, 'crash'>, message: string, rating?: number, where?: string): Promise<boolean> {
  await add({ kind, message, rating, app_version: APP_VERSION, context: { ...deviceInfo(), ...(where ? { where } : {}) }, at: new Date().toISOString() });
  const before = (await loadQueue()).length;
  const sent = await flushFeedback();
  return sent > 0 && sent >= before;
}

/** Records an error caught by the app's error screen (not fatal: the app keeps running). */
export function reportError(err: unknown, where?: string): void {
  add(crashReport(err, false, APP_VERSION, deviceInfo(), where))
    .then(() => flushFeedback())
    .catch(() => {});
}

type Handler = (error: unknown, isFatal?: boolean) => void;
declare const ErrorUtils: { getGlobalHandler(): Handler; setGlobalHandler(h: Handler): void } | undefined;

let installed = false;
/**
 * Catches uncaught JavaScript errors. The report is saved before the app closes (waiting at most
 * about a second) and uploaded on the next launch.
 */
export function installCrashHandler(): void {
  if (installed || typeof ErrorUtils === 'undefined') return;
  installed = true;
  const prev = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    const saved = add(crashReport(error, !!isFatal, APP_VERSION, deviceInfo())).catch(() => {});
    if (!isFatal) {
      prev(error, isFatal);
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      prev(error, isFatal);
    };
    saved.then(finish);
    setTimeout(finish, 1000);
  });
}
