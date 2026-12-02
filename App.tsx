import {
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
  useFonts,
} from '@expo-google-fonts/nunito';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, View, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_PROFILE, DEFAULT_SETTINGS, type UserProfile, type WorkoutSettings } from './src/core/models';
import { DEFAULT_REMINDERS, type ReminderPrefs } from './src/core/reminderPlan';
import { ROUTINES } from './src/core/routines';
import { NavProvider, type Route, useNav } from './src/navigation';
import { AccountScreen } from './src/screens/AccountScreen';
import { BmiScreen } from './src/screens/BmiScreen';
import { ChallengesScreen } from './src/screens/ChallengesScreen';
import { FocusScreen } from './src/screens/FocusScreen';
import { PlanScreen } from './src/screens/PlanScreen';
import { ScanScreen } from './src/screens/ScanScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { SummaryScreen } from './src/screens/SummaryScreen';
import { WorkoutScreen } from './src/screens/WorkoutScreen';
import { syncNow } from './src/services/cloud';
import { applyRestored } from './src/services/cloudApply';
import { updatePip } from './src/services/pip';
import { onReminderTap, refreshStreakSaver } from './src/services/reminders';
import { loadHistory, loadOnboarded, loadProfile, loadReminders, loadSettings, saveProfile, saveReminders, saveSettings } from './src/services/storage';
import { C, applyTheme, prefersReducedMotion, setReducedMotion, themeMode, themeVersion } from './src/theme';

type Boot = { settings: WorkoutSettings; profile: UserProfile; reminders: ReminderPrefs; onboarded: boolean };

export default function App() {
  const [boot, setBoot] = useState<Boot | null>(null);
  // Rounded Nunito font; if it fails to load the app still starts with the system font.
  const [fontsLoaded, fontError] = useFonts({ Nunito_400Regular, Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black });
  const ready = boot && (fontsLoaded || fontError);

  // Appearance: follow the phone's dark mode / reduced motion unless the user picked one.
  const systemScheme = useColorScheme();
  const [systemReduce, setSystemReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSystemReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduce);
    return () => sub.remove();
  }, []);
  const themePref = boot?.settings.theme ?? 'system';
  // Applied during render so every style built below already uses the right palette.
  applyTheme(themePref === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themePref);
  const motionPref = boot?.settings.reduceMotion ?? 'system';
  setReducedMotion(motionPref === 'on' ? true : motionPref === 'off' ? false : systemReduce);

  useEffect(() => {
    Promise.all([
      loadSettings().catch(() => DEFAULT_SETTINGS),
      loadProfile().catch(() => DEFAULT_PROFILE),
      loadReminders().catch(() => DEFAULT_REMINDERS),
      loadOnboarded().catch(() => false),
    ]).then(([settings, profile, reminders, onboarded]) => {
      setBoot({ settings, profile, reminders, onboarded });
      // Keep tonight's streak reminder in step with what was done today.
      loadHistory()
        .then((h) => {
          updatePip(h);
          return refreshStreakSaver(reminders, h);
        })
        .catch(() => {});
    });
  }, []);

  const onSettings = useCallback((s: WorkoutSettings) => {
    setBoot((b) => (b ? { ...b, settings: s } : b));
    saveSettings(s).catch(() => {});
  }, []);

  const onProfile = useCallback((p: UserProfile) => {
    setBoot((b) => (b ? { ...b, profile: p } : b));
    saveProfile(p).catch(() => {});
  }, []);

  const onReminders = useCallback((r: ReminderPrefs) => {
    setBoot((b) => (b ? { ...b, reminders: r } : b));
    saveReminders(r).catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style={themeMode() === 'dark' ? 'light' : 'dark'} />
      {ready ? (
        <NavProvider
          settings={boot.settings}
          onSettings={onSettings}
          profile={boot.profile}
          onProfile={onProfile}
          reminders={boot.reminders}
          onReminders={onReminders}
          initial={boot.onboarded ? [{ name: 'home' }] : [{ name: 'onboarding' }]}
        >
          <Router />
        </NavProvider>
      ) : (
        <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={C.link} />
        </View>
      )}
    </SafeAreaProvider>
  );
}

function Router() {
  const nav = useNav();
  const { route, reset } = nav;

  // Quiet background sync on launch when signed in (does nothing offline or signed out).
  useEffect(() => {
    syncNow({ profile: nav.profile, settings: nav.settings, reminders: nav.reminders })
      .then((r) => (r.restored ? applyRestored(nav, r.restored) : undefined))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tapping a reminder opens its exercise (e.g. a posture nudge opens the posture check).
  useEffect(
    () =>
      onReminderTap(({ exerciseId, routine }) => {
        const routes: Route[] = [{ name: 'home' }];
        const r = routine ? ROUTINES[routine] : undefined;
        if (r) routes.push({ name: 'workout', exerciseId: r.steps[0].exerciseId, run: { routine: r, index: 0 } });
        else if (exerciseId) routes.push({ name: 'workout', exerciseId });
        reset(routes);
      }),
    [reset],
  );

  // Re-mount the current screen when the theme or motion setting changes so every style and
  // animation picks it up (navigation state lives above this, so you stay on the same screen).
  return (
    <View key={`${themeVersion()}-${prefersReducedMotion()}`} style={{ flex: 1, backgroundColor: C.bg }}>
      {screenFor(route)}
    </View>
  );
}

function screenFor(route: Route) {
  switch (route.name) {
    case 'onboarding':
      return <OnboardingScreen />;
    case 'home':
      return <HomeScreen />;
    case 'bmi':
      return <BmiScreen />;
    case 'profile':
      return <ProfileScreen />;
    case 'workout':
      return <WorkoutScreen key={`${route.exerciseId}-${route.run?.index ?? ''}`} exerciseId={route.exerciseId} run={route.run} />;
    case 'summary':
      return <SummaryScreen record={route.record} fromHistory={route.fromHistory} newBadges={route.newBadges} run={route.run} levelUps={route.levelUps} />;
    case 'history':
      return <HistoryScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'plan':
      return <PlanScreen />;
    case 'focus':
      return <FocusScreen />;
    case 'scan':
      return <ScanScreen />;
    case 'account':
      return <AccountScreen />;
    case 'challenges':
      return <ChallengesScreen />;
  }
}
