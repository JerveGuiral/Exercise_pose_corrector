import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_PROFILE, DEFAULT_SETTINGS, type UserProfile, type WorkoutSettings } from './src/core/models';
import { NavProvider, useNav } from './src/navigation';
import { BmiScreen } from './src/screens/BmiScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { SummaryScreen } from './src/screens/SummaryScreen';
import { WorkoutScreen } from './src/screens/WorkoutScreen';
import { loadProfile, loadSettings, saveProfile, saveSettings } from './src/services/storage';
import { C } from './src/theme';

export default function App() {
  const [settings, setSettings] = useState<WorkoutSettings | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    loadSettings().then(setSettings).catch(() => setSettings(DEFAULT_SETTINGS));
    loadProfile().then(setProfile).catch(() => setProfile(DEFAULT_PROFILE));
  }, []);

  const onSettings = useCallback((s: WorkoutSettings) => {
    setSettings(s);
    saveSettings(s).catch(() => {});
  }, []);

  const onProfile = useCallback((p: UserProfile) => {
    setProfile(p);
    saveProfile(p).catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {settings && profile ? (
        <NavProvider settings={settings} onSettings={onSettings} profile={profile} onProfile={onProfile}>
          <Router />
        </NavProvider>
      ) : (
        <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={C.accent} />
        </View>
      )}
    </SafeAreaProvider>
  );
}

function Router() {
  const { route } = useNav();
  switch (route.name) {
    case 'home':
      return <HomeScreen />;
    case 'bmi':
      return <BmiScreen />;
    case 'profile':
      return <ProfileScreen />;
    case 'workout':
      return <WorkoutScreen key={route.exerciseId} exerciseId={route.exerciseId} />;
    case 'summary':
      return <SummaryScreen record={route.record} />;
    case 'history':
      return <HistoryScreen />;
    case 'settings':
      return <SettingsScreen />;
  }
}
