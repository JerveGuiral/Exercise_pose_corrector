import { DEFAULT_PROFILE, DEFAULT_SETTINGS, type UserProfile, type WorkoutSettings } from '../core/models';
import { DEFAULT_REMINDERS, type ReminderPrefs } from '../core/reminderPlan';
import type { Restored } from './cloud';
import { applyReminders } from './reminders';
import { loadHistory, saveOnboarded, savePlan } from './storage';

type Updaters = {
  updateProfile: (p: UserProfile) => void;
  updateSettings: (s: WorkoutSettings) => void;
  updateReminders: (r: ReminderPrefs) => void;
};

/** Applies a cloud backup on a fresh install (new phone), filling gaps with defaults. */
export async function applyRestored(nav: Updaters, r: Restored): Promise<void> {
  if (r.profile) nav.updateProfile({ ...DEFAULT_PROFILE, ...r.profile });
  if (r.settings) nav.updateSettings({ ...DEFAULT_SETTINGS, ...r.settings });
  if (r.reminders) {
    const prefs = { ...DEFAULT_REMINDERS, ...r.reminders };
    nav.updateReminders(prefs);
    applyReminders(prefs, await loadHistory()).catch(() => {});
  }
  if (r.plan !== undefined) await savePlan(r.plan);
  await saveOnboarded();
}
