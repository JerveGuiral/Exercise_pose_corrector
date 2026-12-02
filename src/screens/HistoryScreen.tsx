import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '../components/BottomNav';
import { ReportSheet } from '../components/ReportSheet';
import { Mascot } from '../components/Mascot';
import { Caption, Card, Chip, ConfirmModal, EmptyState, SessionRow, TrendChart } from '../components/ui';
import { EXERCISES } from '../core/exercises';
import type { SessionRecord } from '../core/models';
import { useNav } from '../navigation';
import type { ScanRecord } from '../core/postureScan';
import { clearHistory, loadHistory, loadScans } from '../services/storage';
import { C, R, S, SHADOW, scoreColor, tabular, themed } from '../theme';
import { Text } from '../components/Text';

const DAY_MS = 864e5;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function dayTitle(dayStart: number, today: number): string {
  if (dayStart === today) return 'Today';
  if (dayStart === today - DAY_MS) return 'Yesterday';
  const d = new Date(dayStart);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function HistoryScreen() {
  const nav = useNav();
  const [all, setAll] = useState<SessionRecord[] | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [chartW, setChartW] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    loadHistory().then(setAll);
    loadScans().then(setScans);
  }, [nav.route]);

  const today = startOfDay(new Date());
  const list = useMemo(() => (all ?? []).filter((r) => !filter || r.exerciseId === filter), [all, filter]);
  const trend = useMemo(() => [...list].reverse().map((r) => r.score).filter((x): x is number => x != null), [list]);
  const used = new Set((all ?? []).map((r) => r.exerciseId));

  const sections = useMemo(() => {
    const groups = new Map<number, SessionRecord[]>();
    for (const r of list) {
      const k = startOfDay(new Date(r.date));
      const g = groups.get(k);
      if (g) g.push(r);
      else groups.set(k, [r]);
    }
    return [...groups.entries()].map(([k, data]) => ({ title: dayTitle(k, today), data }));
  }, [list, today]);

  // Last 7 days of activity (all exercises), oldest first.
  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => ({ start: today - (6 - i) * DAY_MS, count: 0, scores: [] as number[] }));
    for (const r of all ?? []) {
      const k = startOfDay(new Date(r.date));
      const d = days.find((x) => x.start === k);
      if (d) {
        d.count++;
        if (r.score != null) d.scores.push(r.score);
      }
    }
    return days;
  }, [all, today]);
  const activeDays = week.filter((d) => d.count > 0).length;

  const header = (
    <View style={{ gap: S.md, marginBottom: S.md }}>
      <Card style={{ gap: S.md }}>
        <View style={s.rowBetween}>
          <Caption icon="calendar-week">Last 7 days</Caption>
          <Text style={s.weekNote}>
            Active <Text style={{ color: C.link, fontWeight: '900' }}>{activeDays}</Text>/7 days
          </Text>
        </View>
        <View style={s.week}>
          {week.map((d) => {
            const avg = d.scores.length ? Math.round(d.scores.reduce((a, b) => a + b, 0) / d.scores.length) : null;
            const on = d.count > 0;
            const isToday = d.start === today;
            return (
              <View
                key={d.start}
                style={s.day}
                accessible
                accessibilityLabel={`${dayTitle(d.start, today)}: ${d.count} session${d.count === 1 ? '' : 's'}${avg != null ? `, average form ${avg}` : ''}`}
              >
                <View style={[s.dayDot, on && { backgroundColor: avg != null ? scoreColor(avg) : C.accent }, isToday && s.dayToday]}>
                  {on ? <Text style={[s.dayCount, tabular]}>{d.count}</Text> : null}
                </View>
                <Text style={[s.dayLabel, isToday && { color: C.text }]}>{WEEKDAYS[new Date(d.start).getDay()].slice(0, 2)}</Text>
              </View>
            );
          })}
        </View>
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
        <Chip label="All" selected={!filter} onPress={() => setFilter(null)} accessibilityLabel="Show all exercises" />
        {EXERCISES.filter((e) => used.has(e.id)).map((e) => (
          <Chip key={e.id} label={e.shortName} selected={filter === e.id} onPress={() => setFilter(e.id)} accessibilityLabel={`Show ${e.name} only`} />
        ))}
      </ScrollView>

      <Card>
        <Caption icon="chart-line">Form score trend</Caption>
        <View
          style={{ height: 150, marginTop: 10, justifyContent: 'center' }}
          onLayout={(ev) => setChartW(ev.nativeEvent.layout.width)}
          accessible
          accessibilityLabel={
            trend.length < 2
              ? 'Not enough sessions for a trend yet'
              : `Form score trend over ${trend.length} sessions, from ${trend[0]} to ${trend[trend.length - 1]}`
          }
        >
          {trend.length < 2 ? (
            <Text style={s.muted}>Do at least two sessions to see a trend.</Text>
          ) : (
            <TrendChart scores={trend} width={chartW} height={150} />
          )}
        </View>
      </Card>

      {scans.length > 0 && (
        <Pressable onPress={() => nav.push({ name: 'scan' })} accessibilityRole="button" accessibilityLabel={`Posture score ${scans[0].score}. Tap to scan again`}>
          <Card>
            <View style={s.rowBetween}>
              <Caption icon="human-handsup">Posture score</Caption>
              <Text style={[s.scanNow, { color: scoreColor(scans[0].score) }]}>{scans[0].score}</Text>
            </View>
            <View style={{ height: 120, marginTop: 8, justifyContent: 'center' }}>
              {scans.length < 2 ? (
                <Text style={s.muted}>Scan again in a week to see your trend. Tap to scan now.</Text>
              ) : (
                <TrendChart scores={[...scans].reverse().map((x) => x.score)} width={chartW} height={120} />
              )}
            </View>
          </Card>
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={s.top}>
        <Text style={[s.title, { flex: 1 }]}>Progress</Text>
        {all && all.length > 0 && (
          <Pressable onPress={() => setReportOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Share progress report" style={s.reportBtn}>
            <MaterialCommunityIcons name="file-chart-outline" size={20} color={C.link} />
            <Text style={s.reportText}>Report</Text>
          </Pressable>
        )}
        {all && all.length > 0 && (
          <Pressable onPress={() => setConfirmClear(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear history" style={s.trashBtn}>
            <MaterialCommunityIcons name="delete-outline" size={20} color={C.bad} />
          </Pressable>
        )}
      </View>

      {all && all.length === 0 ? (
        <View style={s.emptyWrap}>
          <EmptyState
            art={<Mascot size={82} mood="happy" theme={nav.profile.avatar} />}
            title="No sessions yet"
            message="Finish a workout or posture check and your streak, trend and sessions will show up here."
            action="Pick an exercise"
            onAction={() => nav.switchTab('home')}
          />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={header}
          renderSectionHeader={({ section }) => (
            <View style={s.sectionHead}>
              <Caption>{section.title}</Caption>
            </View>
          )}
          renderItem={({ item }) => <SessionRow record={item} onPress={() => nav.push({ name: 'summary', record: item, fromHistory: true })} />}
          contentContainerStyle={s.content}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
        />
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

      <ReportSheet visible={reportOpen} onClose={() => setReportOpen(false)} history={all ?? []} />

      <BottomNav active="history" />
    </SafeAreaView>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.lg, paddingVertical: S.md, minHeight: 64 },
  title: { color: C.text, fontSize: 22, fontWeight: '900' },
  content: { paddingHorizontal: S.lg, paddingBottom: S.xxl },
  trashBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.badSoft, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
  emptyWrap: { flex: 1, paddingHorizontal: S.lg, justifyContent: 'center' },
  muted: { color: C.muted, textAlign: 'center', lineHeight: 20 },
  reportBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 44, paddingHorizontal: 12, borderRadius: R.md, backgroundColor: C.accentSoft, marginRight: 8 },
  reportText: { color: C.link, fontSize: 14, fontWeight: '800' },
  scanNow: { fontSize: 24, fontWeight: '900' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekNote: { color: C.muted, fontSize: 13, fontWeight: '700' },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 6, flex: 1 },
  dayDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  dayToday: { borderWidth: 2, borderColor: C.text },
  dayCount: { color: C.accentInk, fontSize: 13, fontWeight: '900' },
  dayLabel: { color: C.muted, fontSize: 11, fontWeight: '700' },
  sectionHead: { paddingTop: S.sm, paddingBottom: S.sm },
}));
