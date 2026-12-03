import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler } from 'react-native';

import type { SessionRecord, UserProfile, WorkoutSettings } from './core/models';
import type { ReminderPrefs } from './core/reminderPlan';
import type { Routine } from './core/routines';

/** A routine in progress: which step is on camera now, and whether it belongs to the 4-week plan. */
export type RoutineRun = {
  routine: Routine;
  index: number;
  plan?: boolean;
  /** Badges and plan level-ups collected across the routine's steps, shown at the end. */
  earned?: string[];
  levelUps?: string[];
};

/** Bottom-tab destinations. BMI and Settings are pushed from Profile. */
export type TabRoute = 'home' | 'plan' | 'history' | 'profile';

/** A tiny stack navigator: enough for main tabs + workout/summary/detail screens. */
export type Route =
  | { name: 'onboarding'; returning?: boolean }
  | { name: 'home' }
  | { name: 'bmi' }
  | { name: 'profile' }
  | { name: 'editProfile' }
  | { name: 'library' }
  | { name: 'wardrobe' }
  | { name: 'learn' }
  | { name: 'spot' }
  | { name: 'article'; id: string }
  | { name: 'workout'; exerciseId: string; run?: RoutineRun; desk?: boolean }
  | { name: 'summary'; record: SessionRecord; fromHistory?: boolean; newBadges?: string[]; run?: RoutineRun; levelUps?: string[] }
  | { name: 'plan' }
  | { name: 'focus' }
  | { name: 'scan' }
  | { name: 'account' }
  | { name: 'challenges' }
  | { name: 'history' }
  | { name: 'settings' };

type Nav = {
  route: Route;
  push: (r: Route) => void;
  replace: (r: Route) => void;
  switchTab: (tab: TabRoute) => void;
  /** Replace the whole stack (e.g. after onboarding or from a notification). */
  reset: (routes: Route[]) => void;
  back: () => void;
  /** Lets the current screen intercept the hardware back button (return true to block). */
  setBackGuard: (fn: (() => boolean) | null) => void;
  settings: WorkoutSettings;
  updateSettings: (s: WorkoutSettings) => void;
  profile: UserProfile;
  updateProfile: (p: UserProfile) => void;
  reminders: ReminderPrefs;
  updateReminders: (r: ReminderPrefs) => void;
};

const NavContext = createContext<Nav | null>(null);

export function NavProvider({
  children,
  settings,
  onSettings,
  profile,
  onProfile,
  reminders,
  onReminders,
  initial,
}: {
  children: React.ReactNode;
  settings: WorkoutSettings;
  onSettings: (s: WorkoutSettings) => void;
  profile: UserProfile;
  onProfile: (p: UserProfile) => void;
  reminders: ReminderPrefs;
  onReminders: (r: ReminderPrefs) => void;
  initial: Route[];
}) {
  const [stack, setStack] = useState<Route[]>(initial);
  const guard = useRef<(() => boolean) | null>(null);

  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);
  const switchTab = useCallback((tab: TabRoute) => {
    setStack(tab === 'home' ? [{ name: 'home' }] : [{ name: 'home' }, { name: tab }]);
  }, []);
  const reset = useCallback((routes: Route[]) => setStack(routes.length ? routes : [{ name: 'home' }]), []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const setBackGuard = useCallback((fn: (() => boolean) | null) => {
    guard.current = fn;
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (guard.current?.()) return true;
      if (stack.length > 1) {
        back();
        return true;
      }
      return false; // let Android close the app from the home screen
    });
    return () => sub.remove();
  }, [stack.length, back]);

  const value = useMemo(
    () => ({
      route: stack[stack.length - 1],
      push,
      replace,
      switchTab,
      reset,
      back,
      setBackGuard,
      settings,
      updateSettings: onSettings,
      profile,
      updateProfile: onProfile,
      reminders,
      updateReminders: onReminders,
    }),
    [stack, push, replace, switchTab, reset, back, setBackGuard, settings, onSettings, profile, onProfile, reminders, onReminders],
  );
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const n = useContext(NavContext);
  if (!n) throw new Error('useNav must be used inside NavProvider');
  return n;
}
