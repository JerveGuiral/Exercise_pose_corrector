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
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Animated, Easing, Linking, StyleSheet, View, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_PROFILE, DEFAULT_SETTINGS, type UserProfile, type WorkoutSettings } from './src/core/models';
import { DEFAULT_REMINDERS, type ReminderPrefs } from './src/core/reminderPlan';
import { ROUTINES } from './src/core/routines';
import { NavProvider, type Route, type TabRoute, useNav } from './src/navigation';
import { AccountScreen } from './src/screens/AccountScreen';
import { BmiScreen } from './src/screens/BmiScreen';
import { ChallengesScreen } from './src/screens/ChallengesScreen';
import { FocusScreen } from './src/screens/FocusScreen';
import { PlanScreen } from './src/screens/PlanScreen';
import { ScanScreen } from './src/screens/ScanScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { BottomNav } from './src/components/BottomNav';
import { EditProfileScreen } from './src/screens/EditProfileScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { WardrobeScreen } from './src/screens/WardrobeScreen';
import { ArticleScreen } from './src/screens/ArticleScreen';
import { LearnScreen } from './src/screens/LearnScreen';
import { SpotCheckScreen } from './src/screens/SpotCheckScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { SummaryScreen } from './src/screens/SummaryScreen';
import { WorkoutScreen } from './src/screens/WorkoutScreen';
import { signInFromLink, syncNow } from './src/services/cloud';
import { applyRestored } from './src/services/cloudApply';
import { flushFeedback, installCrashHandler, reportError } from './src/services/feedback';
import { Mascot } from './src/components/Mascot';
import { Text } from './src/components/Text';
import { Button } from './src/components/ui';
import { loadGifts } from './src/services/gifts';
import { setPipLook } from './src/services/pip';
import { onReminderTap, refreshStreakSaver } from './src/services/reminders';
import { loadHistory, loadOnboarded, loadProfile, loadReminders, loadSettings, saveProfile, saveReminders, saveSettings } from './src/services/storage';
import { C, applyTheme, prefersReducedMotion, setReducedMotion, themeMode, themeVersion } from './src/theme';

// Save a report for any uncaught error, as early as possible (sent on the next launch).
installCrashHandler();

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
      loadGifts().catch(() => []),
    ]).then(([settings, profile, reminders, onboarded]) => {
      setPipLook(profile.look);
      setBoot({ settings, profile, reminders, onboarded });
      // Send feedback and crash reports saved earlier (offline or from a crash).
      flushFeedback().catch(() => {});
      // Keep tonight's streak reminder in step with what was done today.
      loadHistory()
        .then((h) => refreshStreakSaver(reminders, h))
        .catch(() => {});
    });
  }, []);

  const onSettings = useCallback((s: WorkoutSettings) => {
    setBoot((b) => (b ? { ...b, settings: s } : b));
    saveSettings(s).catch(() => {});
  }, []);

  const onProfile = useCallback((p: UserProfile) => {
    setPipLook(p.look);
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
          initial={boot.onboarded ? (boot.profile.prefs ? [{ name: 'home' }] : [{ name: 'onboarding', returning: true }]) : [{ name: 'onboarding' }]}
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

  // Tapping "Sign in" in the email opens pipcoach://auth-callback…: finish signing in, restore or
  // back up progress, then show the account screen (now signed in).
  useEffect(() => {
    const handle = (url: string | null) => {
      if (!url) return;
      signInFromLink(url)
        .then(async (ok) => {
          if (!ok) return;
          const r = await syncNow({ profile: nav.profile, settings: nav.settings, reminders: nav.reminders }).catch(() => null);
          if (r?.restored) await applyRestored(nav, r.restored);
          reset([{ name: 'home' }, { name: 'account' }]);
        })
        .catch((e) => Alert.alert('Sign-in link', e instanceof Error ? e.message : String(e)));
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tapping a reminder opens its exercise (e.g. a posture nudge opens the posture check).
  useEffect(
    () =>
      onReminderTap(({ exerciseId, routine, spot }) => {
        const routes: Route[] = [{ name: 'home' }];
        const r = routine ? ROUTINES[routine] : undefined;
        // Posture nudges open a 10-second spot-check instead of a long camera session.
        if (spot) routes.push({ name: 'spot' });
        else if (r) routes.push({ name: 'workout', exerciseId: r.steps[0].exerciseId, run: { routine: r, index: 0 } });
        else if (exerciseId) routes.push({ name: 'workout', exerciseId });
        reset(routes);
      }),
    [reset],
  );

  // Re-mount the current screen when the theme or motion setting changes so every style and
  // animation picks it up (navigation state lives above this, so you stay on the same screen).
  return (
    <View key={`${themeVersion()}-${prefersReducedMotion()}`} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScreenIn key={routeKey(route)}>
        <ScreenBoundary where={route.name} onHome={() => reset([{ name: 'home' }])}>
          {screenFor(route)}
        </ScreenBoundary>
      </ScreenIn>
      {TAB_ROUTES.has(route.name) && <BottomNav active={route.name as TabRoute} />}
    </View>
  );
}

/** Screens that show the bottom tab bar. It lives here (not in each screen) so it stays put and its highlight can slide. */
const TAB_ROUTES = new Set<string>(['home', 'plan', 'history', 'profile']);

// Each new screen fades and lifts in (about 220 ms, native driver) so navigation feels smooth.
const routeKeys = new WeakMap<Route, number>();
let routeSeq = 0;
function routeKey(r: Route): number {
  let k = routeKeys.get(r);
  if (k == null) {
    k = ++routeSeq;
    routeKeys.set(r, k);
  }
  return k;
}

/**
 * If a screen crashes, show a friendly message instead of closing the app, and send a report.
 * Each screen gets its own boundary, so going home starts fresh.
 */
class ScreenBoundary extends React.Component<{ where: string; onHome: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    const stack = (info.componentStack ?? '').split('\n').slice(0, 4).join(' ').trim();
    reportError(error, stack ? `${this.props.where} ${stack}` : this.props.where);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={crashStyle.wrap}>
        <Mascot size={96} mood="coaching" />
        <Text style={crashStyle.title}>Oops, something went wrong</Text>
        <Text style={crashStyle.text}>Pip sent a report so it can be fixed. Your progress is safe.</Text>
        <Button label="Back to Today" icon="home" onPress={this.props.onHome} />
      </View>
    );
  }
}

const crashStyle = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
  title: { fontSize: 20, fontWeight: '900', textAlign: 'center' },
  text: { fontSize: 15, lineHeight: 22, textAlign: 'center', opacity: 0.75 },
});

function ScreenIn({ children }: { children: React.ReactNode }) {
  const v = useRef(new Animated.Value(prefersReducedMotion() ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  return (
    <Animated.View style={{ flex: 1, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

function screenFor(route: Route) {
  switch (route.name) {
    case 'onboarding':
      return <OnboardingScreen returning={route.returning} />;
    case 'home':
      return <HomeScreen />;
    case 'bmi':
      return <BmiScreen />;
    case 'profile':
      return <ProfileScreen />;
    case 'editProfile':
      return <EditProfileScreen />;
    case 'library':
      return <LibraryScreen />;
    case 'wardrobe':
      return <WardrobeScreen />;
    case 'learn':
      return <LearnScreen />;
    case 'spot':
      return <SpotCheckScreen />;
    case 'article':
      return <ArticleScreen key={route.id} id={route.id} />;
    case 'workout':
      return <WorkoutScreen key={`${route.exerciseId}-${route.run?.index ?? ''}`} exerciseId={route.exerciseId} run={route.run} desk={route.desk} />;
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
