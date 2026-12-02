import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { exerciseById } from '../core/exercises';
import { type AvatarStyle, type SessionRecord, formatDuration } from '../core/models';
import { cleanRepsOf } from '../core/sync';
import { C, R, S, tabular, themed } from '../theme';
import { ExerciseIcon } from './ExerciseIcon';
import { Mascot } from './Mascot';
import { Button, Sheet } from './ui';
import { Text } from './Text';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Preview sheet with a branded session card; "Share image" sends it through the system share sheet. */
export function ShareSheet({
  visible,
  onClose,
  record,
  streak,
  avatar,
}: {
  visible: boolean;
  onClose: () => void;
  record: SessionRecord;
  streak: number;
  avatar: AvatarStyle;
}) {
  const ref = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
      const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your session' });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const e = exerciseById(record.exerciseId);
  const d = new Date(record.date);
  const amount = e.kind === 'reps' ? `${record.amount}` : formatDuration(record.amount * 1000);
  const amountLabel = e.kind === 'reps' ? 'reps' : e.kind === 'hold' ? 'held' : 'tracked';
  const clean = cleanRepsOf(record);

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View ref={ref} collapsable={false} style={s.card}>
        <View style={s.top}>
          <Text style={s.brand}>
            Pip <Text style={{ color: C.liveAccentSoft }}>Coach</Text>
          </Text>
          <Text style={s.date}>
            {MONTHS[d.getMonth()]} {d.getDate()}, {d.getFullYear()}
          </Text>
        </View>
        <View style={s.middle}>
          <View style={s.exIcon}>
            <ExerciseIcon id={e.id} size={34} color={C.accentInk} />
          </View>
          <Text style={s.exName}>{e.name}</Text>
        </View>
        <View style={s.scoreRow}>
          <View style={{ alignItems: 'center' }}>
            <Text style={[s.score, tabular]}>{record.score ?? '–'}</Text>
            <Text style={s.label}>FORM SCORE</Text>
          </View>
          <Mascot size={86} mood="proud" theme={avatar} />
        </View>
        <View style={s.stats}>
          <Stat value={amount} label={amountLabel} />
          {e.kind === 'reps' && <Stat value={String(clean)} label="clean reps" />}
          {streak > 0 && <Stat value={`${streak}🔥`} label="day streak" />}
        </View>
        <View style={s.footer}>
          <MaterialCommunityIcons name="shield-check" size={14} color={C.onDarkMuted} />
          <Text style={s.footerText}>AI form coach · private, on-device</Text>
        </View>
      </View>

      {error && <Text style={s.error}>{error}</Text>}
      <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.lg }}>
        <Button label="Cancel" variant="outline" onPress={onClose} style={{ flex: 1 }} />
        <Button label={busy ? 'Preparing…' : 'Share image'} icon="share-variant" disabled={busy} onPress={share} style={{ flex: 1.5 }} />
      </View>
    </Sheet>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, tabular]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  card: { backgroundColor: C.accent, borderRadius: R.xxl, padding: S.xl, gap: S.lg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: C.accentInk, fontSize: 20, fontWeight: '900' },
  date: { color: C.onDarkMuted, fontSize: 13, fontWeight: '700' },
  middle: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  exIcon: { width: 54, height: 54, borderRadius: R.lg, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  exName: { color: C.accentInk, fontSize: 24, fontWeight: '900' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.sm },
  score: { color: C.accentInk, fontSize: 72, lineHeight: 78, fontWeight: '900' },
  label: { color: C.onDarkMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  stats: { flexDirection: 'row', gap: S.sm },
  stat: { flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: R.md, paddingVertical: S.md, alignItems: 'center' },
  statValue: { color: C.accentInk, fontSize: 22, fontWeight: '900' },
  statLabel: { color: C.onDarkMuted, fontSize: 12, fontWeight: '700', marginTop: 2 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  footerText: { color: C.onDarkMuted, fontSize: 12, fontWeight: '700' },
  error: { color: C.badInk, backgroundColor: C.badSoft, borderRadius: R.md, padding: 10, marginTop: S.md, fontWeight: '700' },
}));
