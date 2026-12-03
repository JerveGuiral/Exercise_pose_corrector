/**
 * Works out which local notifications to schedule from the user's reminder choices.
 * Pure TypeScript (no Expo imports) so the rules are unit tested in Node.
 */
import { DAY_MS, startOfDay } from './habits';

export type ReminderPrefs = {
  /** Daily "time to train" reminder. */
  daily: boolean;
  dailyHour: number;
  dailyMinute: number;
  /** Posture nudges at a fixed interval during work/study hours on the chosen days. */
  posture: boolean;
  postureEveryMin: number;
  postureStartHour: number;
  postureEndHour: number;
  /** Days for posture nudges, 1 = Sunday … 7 = Saturday. Missing = Monday to Friday. */
  postureDays?: number[];
  /** Evening nudge when today is not done yet and a streak is at stake. */
  streakSaver: boolean;
};

export const DEFAULT_REMINDERS: ReminderPrefs = {
  daily: false,
  dailyHour: 18,
  dailyMinute: 0,
  posture: false,
  postureEveryMin: 60,
  postureStartHour: 9,
  postureEndHour: 17,
  streakSaver: true,
};

/** Interval choices; kept ≥ 45 min so the total stays under iOS's 64 pending-notification limit. */
export const POSTURE_INTERVALS = [45, 60, 90, 120] as const;
export const STREAK_SAVER_HOUR = 20;
/** At most 12 nudges a day, and 60 in a week (+ daily + streak saver stays under iOS's limit of 64). */
export const MAX_POSTURE_PER_DAY = 12;
export const POSTURE_WEEK_BUDGET = 60;
export const WEEKDAYS = [2, 3, 4, 5, 6];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The posture nudge days, cleaned up (valid, unique, sorted). Defaults to Monday–Friday. */
export function postureDays(prefs: ReminderPrefs): number[] {
  const days = [...new Set((prefs.postureDays ?? WEEKDAYS).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b);
  return days.length ? days : WEEKDAYS;
}

/** "Every day", "Weekdays", "Weekends" or a short list like "Mon, Wed, Sat". */
export function daysLabel(days: number[]): string {
  const k = [...days].sort((a, b) => a - b).join(',');
  if (k === '1,2,3,4,5,6,7') return 'Every day';
  if (k === '2,3,4,5,6') return 'Weekdays';
  if (k === '1,7') return 'Weekends';
  return [...days].sort((a, b) => ((a + 5) % 7) - ((b + 5) % 7)).map((d) => DAY_SHORT[d - 1]).join(', ');
}

export type PlannedTrigger =
  | { kind: 'daily'; hour: number; minute: number }
  | { kind: 'weekly'; weekday: number; hour: number; minute: number } // weekday: 1 = Sunday … 7 = Saturday
  | { kind: 'date'; at: number };

export type PlannedNotification = {
  id: string;
  title: string;
  body: string;
  /** Where a tap should take the user. */
  exerciseId?: string;
  /** Tap opens the 10-second posture spot-check. */
  spot?: boolean;
  trigger: PlannedTrigger;
};

const POSTURE_LINES = [
  'Sitting tall? Tap for a 10-second posture check.',
  'Still sitting tall? Roll your shoulders, then tap for a quick check.',
  'Time to unslouch. Ears over shoulders! Tap to check.',
  'Posture break: stand up and stretch, or tap for a 10-second check.',
  'How is your neck? Pull your chin back a little. Tap to check.',
];

/** Times (minutes after midnight) between start and end hours at the given interval, end exclusive. */
export function postureSlots(prefs: ReminderPrefs): number[] {
  const out: number[] = [];
  const window = (prefs.postureEndHour - prefs.postureStartHour) * 60;
  // Widen the interval if needed so a day has at most MAX_POSTURE_PER_DAY nudges and the week
  // stays within POSTURE_WEEK_BUDGET (more days means fewer per day).
  const perDay = Math.min(MAX_POSTURE_PER_DAY, Math.floor(POSTURE_WEEK_BUDGET / postureDays(prefs).length));
  const step = Math.max(45, prefs.postureEveryMin, Math.ceil(window / (perDay + 1)));
  for (let m = prefs.postureStartHour * 60 + step; m < prefs.postureEndHour * 60; m += step) out.push(m);
  return out;
}

/** Recurring reminders (daily + posture). The streak saver is planned separately because it depends on today. */
export function planRecurring(prefs: ReminderPrefs): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  if (prefs.daily) {
    out.push({
      id: 'daily',
      title: 'Time to move 💪',
      body: 'A few minutes of coached reps keeps your streak going.',
      trigger: { kind: 'daily', hour: prefs.dailyHour, minute: prefs.dailyMinute },
    });
  }
  if (prefs.posture) {
    const slots = postureSlots(prefs);
    let i = 0;
    for (const weekday of postureDays(prefs)) {
      for (const m of slots) {
        out.push({
          id: `posture-${weekday}-${m}`,
          title: 'Posture check',
          body: POSTURE_LINES[i++ % POSTURE_LINES.length],
          exerciseId: 'posture',
          spot: true,
          trigger: { kind: 'weekly', weekday, hour: Math.floor(m / 60), minute: m % 60 },
        });
      }
    }
  }
  return out;
}

/**
 * One-off evening reminder for the next day that still needs a session.
 * Returns null when it's off or there is no streak to protect.
 */
export function planStreakSaver(prefs: ReminderPrefs, streakDays: number, todayDone: boolean, now: number = Date.now()): PlannedNotification | null {
  if (!prefs.streakSaver || streakDays < 1) return null;
  const today = startOfDay(now);
  let day = todayDone ? today + DAY_MS : today;
  let at = new Date(day).setHours(STREAK_SAVER_HOUR, 0, 0, 0);
  if (at <= now) {
    day += DAY_MS;
    at = new Date(day).setHours(STREAK_SAVER_HOUR, 0, 0, 0);
  }
  const n = todayDone ? streakDays + 1 : streakDays;
  return {
    id: 'streak-saver',
    title: `Keep your ${n}-day streak 🔥`,
    body: 'One quick set or a 1-minute posture check is enough.',
    trigger: { kind: 'date', at },
  };
}
