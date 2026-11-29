import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { type TabRoute, useNav } from '../navigation';
import { C, SHADOW } from '../theme';

type TabItem = {
  id: TabRoute;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  activeIcon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
};

const TABS: readonly TabItem[] = [
  { id: 'home', label: 'Home', icon: 'home-variant-outline', activeIcon: 'home-variant' },
  { id: 'history', label: 'Recent', icon: 'clock-outline', activeIcon: 'clock' },
  { id: 'bmi', label: 'BMI', icon: 'scale-bathroom', activeIcon: 'scale-bathroom' },
  { id: 'profile', label: 'Profile', icon: 'account-outline', activeIcon: 'account' },
  { id: 'settings', label: 'Settings', icon: 'cog-outline', activeIcon: 'cog' },
];

export function BottomNav({ active }: { active: TabRoute }) {
  const nav = useNav();
  return (
    <SafeAreaView edges={['bottom']} style={s.wrap}>
      <View style={s.bar}>
        {TABS.map((t) => {
          const on = active === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => nav.switchTab(t.id)}
              style={({ pressed }) => [s.tab, pressed && { transform: [{ scale: 0.94 }], opacity: 0.85 }]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
            >
              <View style={[s.pill, on && s.pillOn]}>
                <MaterialCommunityIcons name={on ? t.activeIcon : t.icon} size={21} color={on ? C.accent : C.muted} />
              </View>
              <Text style={[s.label, on && s.labelOn]} numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.line, ...SHADOW.md },
  bar: { flexDirection: 'row', paddingHorizontal: 4, paddingTop: 6, paddingBottom: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 48 },
  pill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  pillOn: { backgroundColor: C.accentSoft },
  label: { color: C.muted, fontSize: 11, fontWeight: '700' },
  labelOn: { color: C.accent, fontWeight: '800' },
});
