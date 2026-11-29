import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { Mascot } from '../components/Mascot';
import { Button, Caption, Card, FadeSlideIn, Header, RepBars, StatTile } from '../components/ui';
import { exerciseById } from '../core/exercises';
import { type SessionRecord, formatDuration } from '../core/models';
import { TIPS } from '../core/tips';
import { useNav } from '../navigation';
import { C, SHADOW, scoreColor, tabular } from '../theme';

export function SummaryScreen({ record }: { record: SessionRecord }) {
  const nav = useNav();
  const e = exerciseById(record.exerciseId);
  const s = record.score;
  const headline = s == null ? 'Session saved' : s >= 85 ? 'Great form' : s >= 70 ? 'Solid work' : 'Keep practicing';
  const faults = Object.entries(record.tally ?? {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const amountLabel = e.kind === 'reps' ? 'Reps' : e.kind === 'hold' ? 'Held' : 'Tracked';
  const amount = e.kind === 'reps' ? String(record.amount) : formatDuration(record.amount * 1000);

  return (
    <SafeAreaView style={st.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header title={e.name} onBack={nav.back} />
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn delay={20}>
          <Card style={st.hero}>
            <Mascot size={62} mood={s == null || s >= 75 ? 'proud' : 'coaching'} theme={nav.profile.avatar} />
            <View style={{ flex: 1, gap: 3 }}>
              <Caption>Session summary</Caption>
              <Text style={st.headline}>{headline}</Text>
            </View>
            <ScoreRing score={s} />
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={80}>
          <View style={st.row}>
            <StatTile label={amountLabel} value={amount} />
            <StatTile label="Sets" value={String(record.sets)} />
            <StatTile label="Time" value={formatDuration(record.durationMs)} />
          </View>
        </FadeSlideIn>

        {record.repScores?.length > 0 && (
          <FadeSlideIn delay={130}>
            <Card style={{ gap: 10 }}>
              <Caption>Score per rep</Caption>
              <RepBars scores={record.repScores} height={84} max={40} />
            </Card>
          </FadeSlideIn>
        )}

        <FadeSlideIn delay={180}>
          <View style={{ gap: 10 }}>
            <Caption>Focus next time</Caption>
            {faults.length === 0 ? (
              <Card style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <MaterialCommunityIcons name="check-decagram" size={22} color={C.good} />
                <Text style={[st.body, { flex: 1 }]}>No form faults detected. Add reps, slow the tempo, or add weight to keep progressing.</Text>
              </Card>
            ) : (
              faults.map(([id, n]) => (
                <Card key={id} style={{ gap: 6 }}>
                  <View style={st.faultHead}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={20} color={C.warn} />
                    <Text style={st.faultTitle}>{e.faults[id] ?? id}</Text>
                    <Text style={st.muted}>{n}×</Text>
                  </View>
                  {TIPS[id] && <Text style={st.muted}>{TIPS[id]}</Text>}
                </Card>
              ))
            )}
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={230}>
          <View style={st.footer}>
            <Button label="Train again" icon="replay" variant="outline" onPress={() => nav.replace({ name: 'workout', exerciseId: e.id })} style={{ flex: 1 }} />
            <Button label="Done" onPress={nav.back} style={{ flex: 1 }} />
          </View>
        </FadeSlideIn>
      </ScrollView>
    </SafeAreaView>
  );
}

function ScoreRing({ score }: { score: number | null }) {
  const size = 96, stroke = 8, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  const color = scoreColor(score);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.panel2} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={circ * (1 - (score ?? 0) / 100)}
          strokeLinecap="round"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <Text style={[{ color, fontSize: 30, fontWeight: '900' }, tabular]}>{score ?? '–'}</Text>
      <Caption>Form</Caption>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, ...SHADOW.md },
  headline: { color: C.text, fontSize: 22, lineHeight: 26, fontWeight: '900' },
  row: { flexDirection: 'row', gap: 8 },
  body: { color: C.text, lineHeight: 21 },
  muted: { color: C.muted, lineHeight: 20 },
  faultHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  faultTitle: { flex: 1, color: C.text, fontSize: 16, fontWeight: '800' },
  footer: { flexDirection: 'row', gap: 8, marginTop: 6 },
});
