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
  /** Posture nudges at a fixed interval during work/study hours, Mon–Fri. */
  posture: boolean;
  postureEveryMin: number;
  postureStartHour: number;
  postureEndHour: number;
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
/** 12/day × 5 weekdays + daily + streak saver = 62, under iOS's limit of 64. */
export const MAX_POSTURE_PER_DAY = 12;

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
  trigger: PlannedTrigger;
};

const POSTURE_LINES = [
  'Quick check: shoulders back, chin tucked, screen at eye level.',
  'Still sitting tall? Roll your shoulders and reset.',
  'Time to unslouch. Ears over shoulders!',
  'Posture break: stand up, stretch for 30 seconds.',
  'How is your neck? Pull your chin back a little.',
];

/** Times (minutes after midnight) between start and end hours at the given interval, end exclusive. */
export function postureSlots(prefs: ReminderPrefs): number[] {
  const out: number[] = [];
  const window = (prefs.postureEndHour - prefs.postureStartHour) * 60;
  // Widen the interval if needed so there are at most MAX_POSTURE_PER_DAY nudges.
  const step = Math.max(45, prefs.postureEveryMin, Math.ceil(window / (MAX_POSTURE_PER_DAY + 1)));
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
    for (let weekday = 2; weekday <= 6; weekday++) {
      for (const m of slots) {
        out.push({
          id: `posture-${weekday}-${m}`,
          title: 'Posture check',
          body: POSTURE_LINES[i++ % POSTURE_LINES.length],
          exerciseId: 'posture',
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
