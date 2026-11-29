import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '../components/BottomNav';
import { Mascot } from '../components/Mascot';
import { Button, Caption, Card, ConfirmModal, FadeSlideIn, SessionRow, TrendChart } from '../components/ui';
import { EXERCISES } from '../core/exercises';
import type { SessionRecord } from '../core/models';
import { useNav } from '../navigation';
import { clearHistory, loadHistory } from '../services/storage';
import { C, SHADOW } from '../theme';

export function HistoryScreen() {
  const nav = useNav();
  const [all, setAll] = useState<SessionRecord[] | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [chartW, setChartW] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    loadHistory().then(setAll);
  }, [nav.route]);

  const list = (all ?? []).filter((r) => !filter || r.exerciseId === filter);
  const trend = [...list].reverse().map((r) => r.score).filter((x): x is number => x != null);
  const used = new Set((all ?? []).map((r) => r.exerciseId));

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={s.top}>
        <Text style={s.title}>Recent Sessions</Text>
        {all && all.length > 0 && (
          <Pressable onPress={() => setConfirmClear(true)} hitSlop={10} accessibilityLabel="Clear history" style={s.trashBtn}>
            <MaterialCommunityIcons name="delete-outline" size={20} color={C.bad} />
          </Pressable>
        )}
      </View>

      {all && all.length === 0 ? (
        <View style={s.emptyWrap}>
          <FadeSlideIn>
            <Card style={s.emptyCard}>
              <Mascot size={82} mood="happy" theme={nav.profile.avatar} />
              <Text style={s.emptyTitle}>No sessions yet</Text>
              <Text style={s.empty}>Complete a workout or posture check and your recent sessions and trend will show up here.</Text>
              <Button label="Pick an exercise" icon="play" onPress={() => nav.switchTab('home')} style={{ marginTop: 6, alignSelf: 'stretch' }} />
            </Card>
          </FadeSlideIn>
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <FadeSlideIn delay={0}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <Chip label="All" selected={!filter} onPress={() => setFilter(null)} />
              {EXERCISES.filter((e) => used.has(e.id)).map((e) => (
                <Chip key={e.id} label={e.shortName} selected={filter === e.id} onPress={() => setFilter(e.id)} />
              ))}
            </ScrollView>
          </FadeSlideIn>

          <FadeSlideIn delay={60}>
            <Card>
              <Caption>Form score trend</Caption>
              <View style={{ height: 150, marginTop: 10, justifyContent: 'center' }} onLayout={(ev) => setChartW(ev.nativeEvent.layout.width)}>
                {trend.length < 2 ? (
                  <Text style={[s.empty, { padding: 0 }]}>Do at least two sessions to see a trend.</Text>
                ) : (
                  <TrendChart scores={trend} width={chartW} height={150} />
                )}
              </View>
            </Card>
          </FadeSlideIn>

          <FadeSlideIn delay={120}>
            <View style={{ gap: 8 }}>
              <Caption>All saved</Caption>
              <View>
                {list.map((r) => (
                  <SessionRow key={r.id} record={r} onPress={() => nav.push({ name: 'summary', record: r })} />
                ))}
              </View>
            </View>
          </FadeSlideIn>
        </ScrollView>
      )}

      <ConfirmModal
        visible={confirmClear}
        icon="delete-outline"
        iconColor={C.bad}
        iconBg={C.badSoft}
        title="Clear all history?"
        message="This permanently removes every saved session from this phone."
        onClose={() => setConfirmClear(false)}
        actions={[
          { label: 'Cancel', variant: 'outline', onPress: () => setConfirmClear(false) },
          {
            label: 'Clear all',
            variant: 'danger',
            onPress: async () => {
              await clearHistory();
              setAll([]);
              setConfirmClear(false);
            },
          },
        ]}
      />

      <BottomNav active="history" />
    </SafeAreaView>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.chip, selected && s.chipOn, pressed && { transform: [{ scale: 0.95 }] }]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text style={[s.chipText, selected && { color: C.accentInk }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { color: C.text, fontSize: 22, fontWeight: '900' },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  trashBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.badSoft, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
  emptyWrap: { flex: 1, paddingHorizontal: 16, justifyContent: 'center' },
  emptyCard: { alignItems: 'center', gap: 10, padding: 24, ...SHADOW.md },
  emptyTitle: { color: C.text, fontSize: 19, fontWeight: '800' },
  empty: { color: C.muted, textAlign: 'center', lineHeight: 20 },
  chip: { backgroundColor: C.panel, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 8, ...SHADOW.sm },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent, ...SHADOW.accent },
  chipText: { color: C.muted, fontWeight: '700', fontSize: 13 },
});
