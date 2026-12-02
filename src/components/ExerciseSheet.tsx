import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { type Exercise, kindLabel } from '../core/exercises';
import { EXERCISE_GROUPS, GROUPS } from '../core/insights';
import { type WorkoutSettings, resolveSettings, withExerciseTargets } from '../core/models';
import { useNav } from '../navigation';
import { C, R, themed, tintFor } from '../theme';
import { DemoCard } from './DemoCard';
import { ExerciseIcon } from './ExerciseIcon';
import { LEVEL_LABEL, LevelDots } from './ExerciseTile';
import { Text } from './Text';
import { Button, Caption, GradientCard, Sheet, Stepper } from './ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** "3 × 10 reps", "3 × 30 s" or "15 min" for this exercise's current targets. */
export function targetLabel(e: Exercise, all: WorkoutSettings): string {
  const t = resolveSettings(all, e.id);
  if (e.kind === 'reps') return `${t.sets} × ${t.targetReps} reps`;
  if (e.kind === 'hold') return `${t.sets} × ${t.holdSeconds} s`;
  return `${t.monitorMinutes} min`;
}

/** Exercise details: demo, difficulty, areas worked, targets, camera setup and form cues. */
export function ExerciseSheet({ exercise: e, onClose, onStart }: { exercise: Exercise | null; onClose: () => void; onStart: (e: Exercise) => void }) {
  const { settings, updateSettings } = useNav();
  if (!e) return null;
  const t = resolveSettings(settings, e.id);
  const setTarget = (patch: Parameters<typeof withExerciseTargets>[2]) => updateSettings(withExerciseTargets(settings, e.id, patch));
  return (
    <Sheet visible onClose={onClose}>
        <View style={s.sheetHead}>
          <GradientCard from={tintFor(e.id).grad[0]} to={tintFor(e.id).grad[1]} style={s.sheetIcon} bubbles={false}>
            <ExerciseIcon id={e.id} size={38} color="#FFFFFF" />
          </GradientCard>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.sheetTitle}>{e.name}</Text>
            <View style={[s.goalBadge, { backgroundColor: tintFor(e.id).bg }]}>
              <MaterialCommunityIcons name={tintFor(e.id).icon as IconName} size={13} color={tintFor(e.id).ink} />
              <Text style={[s.goalBadgeTxt, { color: tintFor(e.id).ink }]}>
                {tintFor(e.id).label} · {kindLabel(e.kind)} · {targetLabel(e, settings)}
              </Text>
            </View>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={s.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={20} color={C.muted} />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
          <View style={{ gap: 8 }}>
            <Caption icon="play-circle-outline">How to do it</Caption>
            <DemoCard exerciseId={e.id} height={180} />
          </View>
          <View style={s.metaRow}>
            <View style={s.metaChip}>
              <LevelDots level={e.level ?? 1} color={tintFor(e.id).ink} dim={C.panel3} />
              <Text style={s.metaText}>{LEVEL_LABEL[e.level ?? 1]}</Text>
            </View>
            {e.muscles ? (
              <View style={[s.metaChip, { flexShrink: 1 }]}>
                <MaterialCommunityIcons name="target" size={14} color={C.muted} />
                <Text style={s.metaText} numberOfLines={1}>
                  {e.muscles}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={s.areas} accessible accessibilityLabel={`Trains: ${(EXERCISE_GROUPS[e.id] ?? []).map((g) => GROUPS.find((x) => x.id === g)!.label).join(', ')}`}>
            {(EXERCISE_GROUPS[e.id] ?? []).map((g) => {
              const info = GROUPS.find((x) => x.id === g)!;
              return (
                <View key={g} style={[s.area, { backgroundColor: tintFor(e.id).bg }]}>
                  <MaterialCommunityIcons name={info.icon as IconName} size={14} color={tintFor(e.id).ink} />
                  <Text style={[s.areaText, { color: tintFor(e.id).ink }]}>{info.label}</Text>
                </View>
              );
            })}
          </View>
          {e.kind !== 'monitor' && (
            <View style={s.targets}>
              <View style={s.targetRow}>
                <Text style={s.targetLabel}>{e.kind === 'reps' ? 'Reps per set' : 'Hold (sec)'}</Text>
                {e.kind === 'reps' ? (
                  <Stepper label={`${e.name} reps per set`} value={t.targetReps} min={1} max={100} onChange={(v) => setTarget({ targetReps: v })} />
                ) : (
                  <Stepper label={`${e.name} hold seconds`} value={t.holdSeconds} min={5} max={600} step={5} onChange={(v) => setTarget({ holdSeconds: v })} />
                )}
              </View>
              <View style={s.targetRow}>
                <Text style={s.targetLabel}>Sets</Text>
                <Stepper label={`${e.name} sets`} value={t.sets} min={1} max={10} onChange={(v) => setTarget({ sets: v })} />
              </View>
            </View>
          )}
          <View style={s.tip}>
            <MaterialCommunityIcons name="camera-outline" size={20} color={C.link} style={{ marginTop: 1 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Caption color={C.link}>Camera setup</Caption>
              <Text style={s.tipText}>{e.cameraTip}</Text>
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <Caption icon="lightbulb-on-outline">Key form cues</Caption>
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
    </Sheet>
  );
}

const s = themed(() =>
  StyleSheet.create({
    targets: { backgroundColor: C.panel2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
    targetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
    targetLabel: { color: C.text, fontSize: 15, fontWeight: '700' },
    sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
    sheetIcon: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    metaChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel2, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 6 },
    metaText: { color: C.text, fontSize: 12.5, fontWeight: '800' },
    sheetTitle: { color: C.text, fontSize: 21, fontWeight: '900' },
    goalBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: R.pill, paddingHorizontal: 9, paddingVertical: 4 },
    goalBadgeTxt: { fontSize: 12, fontWeight: '800' },
    closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
    tip: { flexDirection: 'row', gap: 10, backgroundColor: C.accentSoft, borderRadius: 14, padding: 13 },
    tipText: { color: C.text, lineHeight: 20, fontSize: 13 },
    cue: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
    cueText: { flex: 1, color: C.text, lineHeight: 21, fontSize: 14 },
    sheetActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
    areas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    area: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 5 },
    areaText: { fontSize: 12.5, fontWeight: '800' },
  }),
);
