import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler } from 'react-native';

import type { SessionRecord, UserProfile, WorkoutSettings } from './core/models';

export type TabRoute = 'home' | 'history' | 'bmi' | 'profile' | 'settings';

/** A tiny stack navigator: enough for main tabs + workout/summary/history screens. */
export type Route =
  | { name: 'home' }
  | { name: 'bmi' }
  | { name: 'profile' }
  | { name: 'workout'; exerciseId: string }
  | { name: 'summary'; record: SessionRecord }
  | { name: 'history' }
  | { name: 'settings' };

type Nav = {
  route: Route;
  push: (r: Route) => void;
  replace: (r: Route) => void;
  switchTab: (tab: TabRoute) => void;
  back: () => void;
  /** Lets the current screen intercept the hardware back button (return true to block). */
  setBackGuard: (fn: (() => boolean) | null) => void;
  settings: WorkoutSettings;
  updateSettings: (s: WorkoutSettings) => void;
  profile: UserProfile;
  updateProfile: (p: UserProfile) => void;
};

const NavContext = createContext<Nav | null>(null);

export function NavProvider({
  children,
  settings,
  onSettings,
  profile,
  onProfile,
}: {
  children: React.ReactNode;
  settings: WorkoutSettings;
  onSettings: (s: WorkoutSettings) => void;
  profile: UserProfile;
  onProfile: (p: UserProfile) => void;
}) {
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const guard = useRef<(() => boolean) | null>(null);

  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);
  const switchTab = useCallback((tab: TabRoute) => {
    setStack(tab === 'home' ? [{ name: 'home' }] : [{ name: 'home' }, { name: tab }]);
  }, []);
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
      back,
      setBackGuard,
      settings,
      updateSettings: onSettings,
      profile,
      updateProfile: onProfile,
    }),
    [stack, push, replace, switchTab, back, setBackGuard, settings, onSettings, profile, onProfile],
  );
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const n = useContext(NavContext);
  if (!n) throw new Error('useNav must be used inside NavProvider');
  return n;
}
