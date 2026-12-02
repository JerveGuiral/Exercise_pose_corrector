import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { type TabRoute, useNav } from '../navigation';
import { C, SHADOW, themed } from '../theme';
import { Text } from './Text';

type TabItem = {
  id: TabRoute;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  activeIcon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
};

const TABS: readonly TabItem[] = [
  { id: 'home', label: 'Today', icon: 'white-balance-sunny', activeIcon: 'white-balance-sunny' },
  { id: 'plan', label: 'Plan', icon: 'calendar-check-outline', activeIcon: 'calendar-check' },
  { id: 'history', label: 'Progress', icon: 'chart-line', activeIcon: 'chart-line' },
  { id: 'profile', label: 'Profile', icon: 'account-outline', activeIcon: 'account' },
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

const s = themed(() => StyleSheet.create({
  wrap: { backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.line, ...SHADOW.md },
  bar: { flexDirection: 'row', paddingHorizontal: 4, paddingTop: 6, paddingBottom: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 48 },
  pill: { paddingHorizontal: 18, paddingVertical: 4, borderRadius: 999 },
  pillOn: { backgroundColor: C.accentSoft },
  label: { color: C.muted, fontSize: 12, fontWeight: '700' },
  labelOn: { color: C.link, fontWeight: '800' },
}));
