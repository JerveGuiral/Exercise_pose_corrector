import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '../components/BottomNav';
import { ExerciseIcon } from '../components/ExerciseIcon';
import { Mascot } from '../components/Mascot';
import { Button, Caption, FadeSlideIn, StatTile } from '../components/ui';
import { EXERCISES, type Exercise, type ExerciseKind, exerciseById, kindLabel } from '../core/exercises';
import type { SessionRecord } from '../core/models';
import { useNav } from '../navigation';
import { loadHistory } from '../services/storage';
import { C, SHADOW, scoreColor } from '../theme';

type Filter = 'all' | ExerciseKind;
const FILTERS: ReadonlyArray<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'reps', label: 'Reps' },
  { id: 'hold', label: 'Hold' },
  { id: 'monitor', label: 'Posture' },
];

export function HomeScreen() {
  const nav = useNav();
  const { profile } = nav;
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const refresh = useCallback(() => {
    loadHistory().then(setHistory);
  }, []);
  useEffect(refresh, [refresh, nav.route]);

  const weekAgo = Date.now() - 7 * 864e5;
  const thisWeek = history.filter((r) => new Date(r.date).getTime() > weekAgo).length;
  const totalReps = history.filter((r) => exerciseById(r.exerciseId).kind === 'reps').reduce((a, r) => a + r.amount, 0);
  const recentScores = history.slice(0, 10).map((r) => r.score).filter((x): x is number => x != null);
  const avg = recentScores.length ? Math.round(recentScores.reduce((a, b) => a + b, 0) / recentScores.length) : null;

  const visibleExercises = filter === 'all' ? EXERCISES : EXERCISES.filter((e) => e.kind === filter);
  const rows: Exercise[][] = [];
  for (let i = 0; i < visibleExercises.length; i += 2) {
    rows.push(visibleExercises.slice(i, i + 2));
  }

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={s.top}>
        <Text style={s.brand}>
          Posture <Text style={{ color: C.accent }}>Pal</Text>
        </Text>
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => nav.switchTab('history')}
          hitSlop={8}
          accessibilityLabel="Recent sessions"
          style={({ pressed }) => [s.recentPill, pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]}
        >
          <MaterialCommunityIcons name="clock-outline" size={16} color={C.accent} />
          <Text style={s.recentPillTxt}>{history.length ? `${history.length} saved` : 'Recent'}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn delay={0}>
          <View style={s.heroCard}>
            <Mascot size={66} mood="happy" theme={profile.avatar} />
            <View style={s.heroBody}>
              <Text style={s.heroTitle}>Hi {profile.name || 'there'}! Ready to move?</Text>
              <Text style={s.heroSub}>Choose an exercise below for live pose coaching.</Text>
            </View>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={60}>
          <View style={s.statRow}>
            <StatTile label="This week" value={String(thisWeek)} />
            <StatTile label="Total reps" value={String(totalReps)} />
            <StatTile label="Avg form" value={avg == null ? '–' : String(avg)} color={scoreColor(avg)} />
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={110}>
          <View style={s.sectionHeader}>
            <Caption>Exercises</Caption>
            <View style={s.filterRow}>
              {FILTERS.map((f) => {
                const on = filter === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setFilter(f.id)}
                    style={({ pressed }) => [s.filterChip, on && s.filterChipOn, pressed && { transform: [{ scale: 0.95 }] }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[s.filterText, on && { color: C.accentInk }]}>{f.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={160}>
          <View style={s.grid}>
            {rows.map((pair, idx) => (
              <View key={idx} style={s.gridRow}>
                {pair.map((e) => (
                  <Pressable
                    key={e.id}
                    onPress={() => setPicked(e)}
                    style={({ pressed }) => [s.tile, pressed && { backgroundColor: C.panel2, transform: [{ scale: 0.97 }] }]}
                    accessibilityRole="button"
                    accessibilityLabel={e.name}
                  >
                    <View style={s.tileTop}>
                      <View style={s.tileIcon}>
                        <ExerciseIcon id={e.id} size={26} color={C.accent} />
                      </View>
                      <View style={s.kindBadge}>
                        <Text style={s.kindText}>{e.kind === 'reps' ? 'Reps' : e.kind === 'hold' ? 'Hold' : 'Desk'}</Text>
                      </View>
                    </View>
                    <Text style={s.tileTitle} numberOfLines={1}>
                      {e.name}
                    </Text>
                  </Pressable>
                ))}
                {pair.length === 1 && <View style={s.tileSpacer} />}
              </View>
            ))}
          </View>
        </FadeSlideIn>
      </ScrollView>

      <ExerciseSheet
        exercise={picked}
        onClose={() => setPicked(null)}
        onStart={(e) => {
          setPicked(null);
          nav.push({ name: 'workout', exerciseId: e.id });
        }}
      />

      <BottomNav active="home" />
    </SafeAreaView>
  );
}

function ExerciseSheet({ exercise: e, onClose, onStart }: { exercise: Exercise | null; onClose: () => void; onStart: (e: Exercise) => void }) {
  const { settings } = useNav();
  if (!e) return null;
  const goal =
    e.kind === 'reps'
      ? `${settings.sets} sets × ${settings.targetReps} reps`
      : e.kind === 'hold'
        ? `${settings.sets} sets × ${settings.holdSeconds} s`
        : `${settings.monitorMinutes} min`;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <SafeAreaView edges={['bottom']} style={s.sheet}>
        <View style={s.grabber} />
        <View style={s.sheetHead}>
          <View style={s.sheetIcon}>
            <ExerciseIcon id={e.id} size={30} color={C.accent} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.sheetTitle}>{e.name}</Text>
            <View style={s.goalBadge}>
              <Text style={s.goalBadgeTxt}>
                {kindLabel(e.kind)} · {goal}
              </Text>
            </View>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={s.closeBtn} accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={20} color={C.muted} />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
          <View style={s.tip}>
            <MaterialCommunityIcons name="camera-outline" size={20} color={C.accent} style={{ marginTop: 1 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Caption color={C.accent}>Camera setup</Caption>
              <Text style={s.tipText}>{e.cameraTip}</Text>
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <Caption>Key form cues</Caption>
            {e.cues.slice(0, 3).map((c) => (
              <View key={c} style={s.cue}>
                <MaterialCommunityIcons name="check-circle-outline" size={17} color={C.good} style={{ marginTop: 2 }} />
                <Text style={s.cueText}>{c}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
        <View style={s.sheetActions}>
          <Button label="Cancel" variant="outline" onPress={onClose} style={{ flex: 1 }} />
          <Button label="Open camera" icon="play" onPress={() => onStart(e)} style={{ flex: 1.6 }} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  brand: { color: C.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  recentPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, ...SHADOW.sm },
  recentPillTxt: { color: C.text, fontSize: 12, fontWeight: '700' },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: C.panel,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.line,
    padding: 15,
    ...SHADOW.md,
  },
  heroBody: { flex: 1, gap: 3 },
  heroTitle: { color: C.text, fontSize: 17, fontWeight: '800' },
  heroSub: { color: C.muted, fontSize: 13, lineHeight: 18 },
  statRow: { flexDirection: 'row', gap: 10 },
  sectionHeader: { gap: 10 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: { backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, ...SHADOW.sm },
  filterChipOn: { backgroundColor: C.accent, borderColor: C.accent, ...SHADOW.accent },
  filterText: { color: C.muted, fontSize: 13, fontWeight: '700' },
  grid: { gap: 12 },
  gridRow: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    minHeight: 114,
    backgroundColor: C.panel,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
    justifyContent: 'space-between',
    gap: 14,
    ...SHADOW.sm,
  },
  tileSpacer: { flex: 1 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: C.accentSoft, borderWidth: 1, borderColor: 'rgba(13,148,136,0.14)', alignItems: 'center', justifyContent: 'center' },
  kindBadge: { backgroundColor: C.panel2, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  kindText: { color: C.muted, fontSize: 11, fontWeight: '700' },
  tileTitle: { color: C.text, fontSize: 16, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.48)' },
  sheet: { backgroundColor: C.panel, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18, ...SHADOW.lg },
  grabber: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: C.line, marginBottom: 14 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  sheetIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { color: C.text, fontSize: 21, fontWeight: '900' },
  goalBadge: { alignSelf: 'flex-start', backgroundColor: C.panel2, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  goalBadgeTxt: { color: C.muted, fontSize: 11, fontWeight: '700' },
  closeBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  tip: { flexDirection: 'row', gap: 10, backgroundColor: C.accentSoft, borderRadius: 14, padding: 13 },
  tipText: { color: C.text, lineHeight: 20, fontSize: 13 },
  cue: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  cueText: { flex: 1, color: C.text, lineHeight: 21, fontSize: 14 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
});
