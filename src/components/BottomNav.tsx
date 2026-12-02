import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { sessionById } from '../core/sessions';
import { type Route, type TabRoute, useNav } from '../navigation';
import { C, R, S, SHADOW, T, prefersReducedMotion, themed } from '../theme';
import { Text } from './Text';
import { GradientCard, PressableScale, Sheet } from './ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
type TabItem = { id: TabRoute; label: string; icon: IconName; activeIcon: IconName; slot: number };

/** Five slots: two tabs, the centre Quick start button, two tabs. */
const TABS: readonly TabItem[] = [
  { id: 'home', label: 'Today', icon: 'home-variant-outline', activeIcon: 'home-variant', slot: 0 },
  { id: 'plan', label: 'Plan', icon: 'calendar-check-outline', activeIcon: 'calendar-check', slot: 1 },
  { id: 'history', label: 'Progress', icon: 'chart-box-outline', activeIcon: 'chart-box', slot: 3 },
  { id: 'profile', label: 'Profile', icon: 'account-circle-outline', activeIcon: 'account-circle', slot: 4 },
];

/**
 * Floating tab bar with a highlight that slides to the active tab, and a raised centre button
 * for the things people start most (one tap from anywhere).
 */
export function BottomNav({ active }: { active: TabRoute }) {
  const nav = useNav();
  const [w, setW] = useState(0);
  const [quick, setQuick] = useState(false);
  const slot = TABS.find((t) => t.id === active)?.slot ?? 0;
  const x = useRef(new Animated.Value(slot)).current;

  useEffect(() => {
    if (prefersReducedMotion()) x.setValue(slot);
    else Animated.spring(x, { toValue: slot, useNativeDriver: true, friction: 8, tension: 90 }).start();
  }, [slot, x]);

  const tap = (fn: () => void) => {
    if (nav.settings.haptics) Haptics.selectionAsync().catch(() => {});
    fn();
  };
  const slotW = w / 5;

  return (
    <SafeAreaView edges={['bottom']} style={s.wrap}>
      <View style={s.bar} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityRole="tablist">
        {w > 0 && (
          <Animated.View pointerEvents="none" style={[s.indicator, { width: slotW, transform: [{ translateX: Animated.multiply(x, slotW) }] }]}>
            <View style={s.indicatorPill} />
          </Animated.View>
        )}
        {TABS.slice(0, 2).map((t) => (
          <Tab key={t.id} t={t} on={active === t.id} onPress={() => tap(() => nav.switchTab(t.id))} />
        ))}
        <View style={s.centerSlot} />
        {TABS.slice(2).map((t) => (
          <Tab key={t.id} t={t} on={active === t.id} onPress={() => tap(() => nav.switchTab(t.id))} />
        ))}
      </View>

      <View style={s.fabWrap} pointerEvents="box-none">
        <PressableScale onPress={() => tap(() => setQuick(true))} scaleTo={0.9} accessibilityLabel="Quick start: posture check, scan, desk break and more" style={s.fabRing}>
          <GradientCard from={C.accent} to={C.accentDeep} style={s.fab} bubbles={false}>
            <MaterialCommunityIcons name="lightning-bolt" size={28} color={C.accentInk} />
          </GradientCard>
        </PressableScale>
      </View>

      <QuickStart
        visible={quick}
        onClose={() => setQuick(false)}
        onGo={(r) => {
          setQuick(false);
          nav.push(r);
        }}
      />
    </SafeAreaView>
  );
}

function Tab({ t, on, onPress }: { t: TabItem; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label}>
      <View style={s.iconBox}>
        <MaterialCommunityIcons name={on ? t.activeIcon : t.icon} size={24} color={on ? C.link : C.muted} />
      </View>
      <Text style={[s.label, on && s.labelOn]} numberOfLines={1}>
        {t.label}
      </Text>
    </Pressable>
  );
}

const QUICK: ReadonlyArray<{ icon: IconName; title: string; sub: string; from: string; to: string; route: () => Route }> = [
  { icon: 'human-handsup', title: 'Posture check', sub: 'Live slouch alerts while you sit', from: '#0E9A82', to: '#08665A', route: () => ({ name: 'workout', exerciseId: 'posture' }) },
  { icon: 'radar', title: 'Posture Scan', sub: 'Your posture score in 20 seconds', from: '#7C5CFF', to: '#5634E0', route: () => ({ name: 'scan' }) },
  {
    icon: 'chair-rolling',
    title: '3-minute desk break',
    sub: 'Neck, shoulders and upper back',
    from: '#D07000',
    to: '#9E4A00',
    route: () => {
      const x = sessionById('s-desk')!;
      return { name: 'workout', exerciseId: x.steps[0].exerciseId, run: { routine: x, index: 0 } };
    },
  },
  { icon: 'timer-sand', title: 'Focus timer', sub: 'Study or work with posture breaks', from: '#EE4A62', to: '#B8243F', route: () => ({ name: 'focus' }) },
  { icon: 'magnify', title: 'Browse all exercises', sub: 'Search by name or body part', from: '#6F57F2', to: '#4527B8', route: () => ({ name: 'library' }) },
];

function QuickStart({ visible, onClose, onGo }: { visible: boolean; onClose: () => void; onGo: (r: Route) => void }) {
  if (!visible) return null;
  return (
    <Sheet visible onClose={onClose}>
      <Text style={[T.title, { marginBottom: S.xs }]}>Quick start</Text>
      <Text style={s.quickSub}>Jump straight in. Pip is ready when you are.</Text>
      <View style={{ gap: S.sm, marginTop: S.md }}>
        {QUICK.map((q) => (
          <PressableScale key={q.title} onPress={() => onGo(q.route())} scaleTo={0.97} style={s.quickRow} accessibilityLabel={`${q.title}. ${q.sub}`}>
            <GradientCard from={q.from} to={q.to} style={s.quickIcon} bubbles={false}>
              <MaterialCommunityIcons name={q.icon} size={22} color="#FFFFFF" />
            </GradientCard>
            <View style={{ flex: 1 }}>
              <Text style={s.quickTitle}>{q.title}</Text>
              <Text style={s.quickRowSub}>{q.sub}</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={C.muted} />
          </PressableScale>
        ))}
      </View>
    </Sheet>
  );
}

const s = themed(() =>
  StyleSheet.create({
    wrap: { backgroundColor: C.bg, paddingHorizontal: 12, paddingTop: 6 },
    bar: { flexDirection: 'row', backgroundColor: C.panel, borderRadius: 28, borderWidth: 1, borderColor: C.line, height: 66, marginBottom: 8, ...SHADOW.lg },
    indicator: { position: 'absolute', top: 0, bottom: 0, left: 0, alignItems: 'center', paddingTop: 7 },
    indicatorPill: { width: 56, height: 32, borderRadius: 16, backgroundColor: C.accentSoft },
    tab: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 7, gap: 2 },
    iconBox: { height: 32, alignItems: 'center', justifyContent: 'center' },
    label: { color: C.muted, fontSize: 11.5, fontWeight: '700' },
    labelOn: { color: C.link, fontWeight: '900' },
    centerSlot: { flex: 1 },
    fabWrap: { position: 'absolute', top: -18, left: 0, right: 0, alignItems: 'center' },
    fabRing: { width: 70, height: 70, borderRadius: 35, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
    fab: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', ...SHADOW.accent },
    quickSub: { color: C.muted, fontSize: 14 },
    quickRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel2, borderRadius: R.lg, padding: S.md },
    quickIcon: { width: 46, height: 46, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    quickTitle: { color: C.text, fontSize: 15.5, fontWeight: '900' },
    quickRowSub: { color: C.muted, fontSize: 12.5, marginTop: 1 },
  }),
);
