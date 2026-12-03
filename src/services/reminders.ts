/**
 * Local notifications (no server). Turns the plan from core/reminderPlan into
 * scheduled expo-notifications, and keeps the one-off streak saver up to date.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { computeStreak } from '../core/habits';
import type { SessionRecord } from '../core/models';
import { type PlannedNotification, type ReminderPrefs, planRecurring, planStreakSaver } from '../core/reminderPlan';

const CHANNEL = 'reminders';
const STREAK_ID = 'streak-saver';
const FOCUS_ID = 'focus-end';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 120, 80, 120],
  });
}

export async function hasPermission(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted;
}

/** Asks only if not decided yet. Returns whether notifications are allowed. */
export async function requestPermission(): Promise<boolean> {
  await ensureChannel();
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

function toTrigger(t: PlannedNotification['trigger']): Notifications.NotificationTriggerInput {
  const T = Notifications.SchedulableTriggerInputTypes;
  switch (t.kind) {
    case 'daily':
      return { type: T.DAILY, hour: t.hour, minute: t.minute, channelId: CHANNEL };
    case 'weekly':
      return { type: T.WEEKLY, weekday: t.weekday, hour: t.hour, minute: t.minute, channelId: CHANNEL };
    case 'date':
      return { type: T.DATE, date: t.at, channelId: CHANNEL };
  }
}

async function schedule(n: PlannedNotification) {
  await Notifications.scheduleNotificationAsync({
    identifier: n.id,
    content: { title: n.title, body: n.body, data: { ...(n.exerciseId ? { exerciseId: n.exerciseId } : {}), ...(n.spot ? { spot: true } : {}) } },
    trigger: toTrigger(n.trigger),
  });
}

/** Replaces every scheduled reminder to match `prefs` and the current streak. */
export async function applyReminders(prefs: ReminderPrefs, history: SessionRecord[]): Promise<void> {
  if (!(await hasPermission())) return;
  await ensureChannel();
  // Replace reminders, but leave a running focus-timer alert alone.
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if (n.identifier !== FOCUS_ID) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  for (const n of planRecurring(prefs)) await schedule(n);
  await refreshStreakSaver(prefs, history);
}

/** Call after each saved session so the evening nudge skips days you already trained. */
export async function refreshStreakSaver(prefs: ReminderPrefs, history: SessionRecord[]): Promise<void> {
  if (!(await hasPermission())) return;
  await Notifications.cancelScheduledNotificationAsync(STREAK_ID).catch(() => {});
  const s = computeStreak(history);
  const n = planStreakSaver(prefs, s.days, s.todayDone);
  if (n) await schedule(n);
}


/** One-off alert when a focus block or break ends (works with the app in the background). */
export async function scheduleFocusEnd(at: number, phase: 'focus' | 'break'): Promise<void> {
  await cancelFocusEnd();
  if (!(await requestPermission().catch(() => false))) return;
  await Notifications.scheduleNotificationAsync({
    identifier: FOCUS_ID,
    content:
      phase === 'focus'
        ? { title: 'Break time 🧘', body: 'Great focus! Tap for a 2-minute posture reset.', data: { routine: 'break' } }
        : { title: 'Back to it 🎯', body: 'Break over. Sit tall and start your next focus block.', data: {} },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
  });
}

export async function cancelFocusEnd(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(FOCUS_ID).catch(() => {});
}

export type ReminderTarget = { exerciseId: string | null; routine: string | null; spot: boolean };

/** Calls `onOpen` when the user taps a reminder (including the one that launched the app). */
export function onReminderTap(onOpen: (target: ReminderTarget) => void): () => void {
  const handle = (r: Notifications.NotificationResponse | null) => {
    if (!r) return;
    const data = r.notification.request.content.data ?? {};
    const str = (v: unknown) => (typeof v === 'string' ? v : null);
    onOpen({ exerciseId: str(data.exerciseId), routine: str(data.routine), spot: data.spot === true });
  };
  const last = Notifications.getLastNotificationResponse();
  if (last) {
    handle(last);
    Notifications.clearLastNotificationResponse();
  }
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
