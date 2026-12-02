import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import type { SessionRecord } from '../core/models';
import type { PlanState } from '../core/plans';
import type { ScanRecord } from '../core/postureScan';
import { type ReportPeriod, buildReport, reportHtml } from '../core/report';
import { useNav } from '../navigation';
import { loadPlan, loadScans } from '../services/storage';
import { C, R, S, tabular, themed } from '../theme';
import { Mascot } from './Mascot';
import { Text } from './Text';
import { Button, Chip, Sheet } from './ui';

/** Weekly / monthly progress report: preview, then share as an image or a PDF. */
export function ReportSheet({ visible, onClose, history }: { visible: boolean; onClose: () => void; history: SessionRecord[] }) {
  const { profile } = useNav();
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [busy, setBusy] = useState<'image' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<View>(null);

  useEffect(() => {
    if (!visible) return;
    loadScans().then(setScans);
    loadPlan().then(setPlan);
  }, [visible]);

  const r = useMemo(() => buildReport(history, scans, plan, period), [history, scans, plan, period]);

  const share = async (kind: 'image' | 'pdf') => {
    setBusy(kind);
    setError(null);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
      if (kind === 'image') {
        const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your progress' });
      } else {
        const { uri } = await Print.printToFileAsync({ html: reportHtml(r, profile.name.trim()) });
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Share your progress report' });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const tile = (value: string, label: string, color: string = C.accentInk) => (
    <View style={s.tile}>
      <Text style={[s.tileValue, tabular, { color }]}>{value}</Text>
      <Text style={s.tileLabel}>{label}</Text>
    </View>
  );

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: S.md }}>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Chip label="Last 7 days" icon="calendar-week" selected={period === 'week'} onPress={() => setPeriod('week')} />
          <Chip label="Last 30 days" icon="calendar-month" selected={period === 'month'} onPress={() => setPeriod('month')} />
        </View>

        {/* The card that gets shared as an image */}
        <View ref={ref} collapsable={false} style={s.card}>
          <View style={s.head}>
            <Mascot size={48} mood="proud" theme={profile.avatar} animated={false} />
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Pip Coach report</Text>
              <Text style={s.sub}>
                {profile.name.trim() || 'My progress'} · {period === 'week' ? 'last 7 days' : 'last 30 days'}
              </Text>
            </View>
          </View>
          <View style={s.tiles}>
            {tile(String(r.sessions), 'sessions')}
            {tile(String(r.activeDays), 'active days')}
            {tile(r.avgForm == null ? '–' : String(r.avgForm), 'avg form')}
          </View>
          <View style={s.tiles}>
            {tile(String(r.cleanReps), 'clean reps')}
            {tile(
              r.posture.latest == null ? '–' : `${r.posture.latest}${r.posture.change ? ` ${r.posture.change > 0 ? '▲' : '▼'}${Math.abs(r.posture.change)}` : ''}`,
              'posture score',
            )}
            {tile(`${r.streak}🔥`, 'day streak')}
          </View>
          {r.highlights.length > 0 && (
            <View style={{ gap: 4 }}>
              {r.highlights.slice(0, 3).map((h) => (
                <View key={h} style={s.hl}>
                  <MaterialCommunityIcons name="star-four-points" size={13} color={C.xp} />
                  <Text style={s.hlText}>{h}</Text>
                </View>
              ))}
            </View>
          )}
          {r.topFaults[0] && (
            <Text style={s.work}>
              Working on: {r.topFaults.map((f) => f.label.toLowerCase()).join(', ')}
            </Text>
          )}
        </View>

        {r.sessions === 0 && <Text style={s.empty}>No sessions in this period yet. The report fills in as you train.</Text>}
        {error && <Text style={s.error}>{error}</Text>}

        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Button label={busy === 'image' ? 'Preparing…' : 'Share image'} icon="image-outline" variant="outline" disabled={!!busy} onPress={() => share('image')} style={{ flex: 1 }} />
          <Button label={busy === 'pdf' ? 'Preparing…' : 'Share PDF'} icon="file-pdf-box" disabled={!!busy} onPress={() => share('pdf')} style={{ flex: 1 }} />
        </View>
        <Text style={s.empty}>The PDF adds a per-exercise table, totals and plan progress, handy for a PE teacher, coach or physio.</Text>
      </View>
    </Sheet>
  );
}

const s = themed(() => StyleSheet.create({
  card: { backgroundColor: C.accent, borderRadius: R.xl, padding: S.lg, gap: S.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  title: { color: C.accentInk, fontSize: 19, fontWeight: '900' },
  sub: { color: C.onDarkMuted, fontSize: 13, fontWeight: '700' },
  tiles: { flexDirection: 'row', gap: S.sm },
  tile: { flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: R.md, paddingVertical: S.sm, alignItems: 'center' },
  tileValue: { fontSize: 20, fontWeight: '900' },
  tileLabel: { color: C.onDarkMuted, fontSize: 11, fontWeight: '700', marginTop: 1 },
  hl: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hlText: { color: C.accentInk, fontSize: 13, fontWeight: '700' },
  work: { color: C.onDarkMuted, fontSize: 12, fontWeight: '700' },
  empty: { color: C.muted, fontSize: 12, textAlign: 'center' },
  error: { color: C.badInk, backgroundColor: C.badSoft, borderRadius: R.md, padding: 10, fontWeight: '700' },
}));

