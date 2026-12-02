import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { exerciseById } from '../core/exercises';
import { describeStep } from '../core/routines';
import { type Focus, type Session, sessionMinutes } from '../core/sessions';
import { C, CATEGORY, type Category, R, S, SHADOW, T, tabular, themed, tintFor } from '../theme';
import { ExerciseIcon } from './ExerciseIcon';
import { LEVEL_LABEL, LevelDots, Sparkle } from './ExerciseTile';
import { Text } from './Text';
import { Button, Caption, GradientCard, PressableScale, Sheet } from './ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const FOCUS_CATEGORY: Record<Focus, Category> = { posture: 'posture', pain: 'posture', mobility: 'posture', strength: 'strength', core: 'core', cardio: 'cardio' };
export const sessionTint = (x: Session) => CATEGORY[FOCUS_CATEGORY[x.focus[0]]];

/** Big colourful card for the "Sessions for you" carousel. */
export function SessionCard({ session: x, onPress, width = 232 }: { session: Session; onPress: () => void; width?: number }) {
  const t = sessionTint(x);
  const min = sessionMinutes(x);
  const ids = [...new Set(x.steps.map((st) => st.exerciseId))];
  return (
    <PressableScale onPress={onPress} accessibilityLabel={`${x.title}, about ${min} minutes, ${x.steps.length} exercises. ${x.tagline}`} style={[s.cardWrap, { width }]}>
      <GradientCard from={t.grad[0]} to={t.grad[1]} style={s.card}>
        <View style={s.bigIcon} pointerEvents="none">
          <MaterialCommunityIcons name={x.icon as IconName} size={112} color="rgba(255,255,255,0.14)" />
        </View>
        <View style={s.sparkle} pointerEvents="none">
          <Sparkle size={16} />
        </View>
        <View style={s.topRow}>
          <View style={s.pill}>
            <MaterialCommunityIcons name="clock-outline" size={12} color="#FFFFFF" />
            <Text style={[s.pillText, tabular]}>{min} min</Text>
          </View>
          <View style={s.pill}>
            <LevelDots level={x.level} />
          </View>
        </View>
        <View style={{ flex: 1 }} />
        <Text style={s.title} numberOfLines={2}>
          {x.title}
        </Text>
        <View style={s.bottomRow}>
          <View style={s.icons}>
            {ids.slice(0, 4).map((id) => (
              <View key={id} style={s.mini}>
                <ExerciseIcon id={id} size={18} color="#FFFFFF" />
              </View>
            ))}
            {ids.length > 4 && <Text style={s.more}>+{ids.length - 4}</Text>}
          </View>
          <View style={s.play}>
            <MaterialCommunityIcons name="play" size={20} color={t.grad[1]} />
          </View>
        </View>
      </GradientCard>
    </PressableScale>
  );
}

/** A compact row version for search results. */
export function SessionRow({ session: x, onPress }: { session: Session; onPress: () => void }) {
  const t = sessionTint(x);
  return (
    <PressableScale onPress={onPress} scaleTo={0.97} style={s.row} accessibilityLabel={`${x.title}, about ${sessionMinutes(x)} minutes`}>
      <GradientCard from={t.grad[0]} to={t.grad[1]} style={s.rowIcon} bubbles={false}>
        <MaterialCommunityIcons name={x.icon as IconName} size={22} color="#FFFFFF" />
      </GradientCard>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{x.title}</Text>
        <Text style={s.rowSub} numberOfLines={1}>
          {sessionMinutes(x)} min · {x.steps.length} exercises · {x.tagline}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={C.muted} />
    </PressableScale>
  );
}

/** Details before starting: why it helps, every step with its target, and a big start button. */
export function SessionSheet({ session: x, onClose, onStart }: { session: Session | null; onClose: () => void; onStart: (x: Session) => void }) {
  if (!x) return null;
  const t = sessionTint(x);
  return (
    <Sheet visible onClose={onClose}>
      <GradientCard from={t.grad[0]} to={t.grad[1]} style={s.sheetHero}>
        <View style={s.bigIconSheet} pointerEvents="none">
          <MaterialCommunityIcons name={x.icon as IconName} size={96} color="rgba(255,255,255,0.16)" />
        </View>
        <View style={s.topRow}>
          <View style={s.pill}>
            <MaterialCommunityIcons name="clock-outline" size={12} color="#FFFFFF" />
            <Text style={[s.pillText, tabular]}>{sessionMinutes(x)} min</Text>
          </View>
          <View style={s.pill}>
            <Text style={s.pillText}>{LEVEL_LABEL[x.level]}</Text>
          </View>
          <View style={{ flex: 1 }} />
          <Pressable onPress={onClose} hitSlop={10} style={s.close} accessibilityRole="button" accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
        <Text style={s.sheetTitle}>{x.title}</Text>
        <Text style={s.sheetTag}>{x.tagline}</Text>
      </GradientCard>
      <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: S.md, paddingTop: S.md }} showsVerticalScrollIndicator={false}>
        <View style={s.why}>
          <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color={C.link} style={{ marginTop: 1 }} />
          <Text style={s.whyText}>{x.why}</Text>
        </View>
        <Caption icon="format-list-numbered">{`${x.steps.length} exercises, back to back`}</Caption>
        {x.steps.map((st, i) => {
          const e = exerciseById(st.exerciseId);
          const et = tintFor(e.id);
          return (
            <View key={`${st.exerciseId}-${i}`} style={s.step}>
              <Text style={[s.stepNum, tabular]}>{i + 1}</Text>
              <GradientCard from={et.grad[0]} to={et.grad[1]} style={s.stepIcon} bubbles={false}>
                <ExerciseIcon id={e.id} size={26} color="#FFFFFF" />
              </GradientCard>
              <View style={{ flex: 1 }}>
                <Text style={s.stepName}>{e.name}</Text>
                {e.muscles ? <Text style={s.stepSub}>{e.muscles}</Text> : null}
              </View>
              <Text style={[s.stepTarget, tabular]}>{describeStep(st)}</Text>
            </View>
          );
        })}
      </ScrollView>
      <Button label="Start session" icon="play" onPress={() => onStart(x)} style={{ marginTop: S.lg }} />
    </Sheet>
  );
}

const s = themed(() =>
  StyleSheet.create({
    cardWrap: { borderRadius: R.xxl, ...SHADOW.md },
    card: { height: 176, padding: S.lg, borderRadius: R.xxl },
    bigIcon: { position: 'absolute', right: -14, bottom: -10 },
    bigIconSheet: { position: 'absolute', right: -8, bottom: -16 },
    sparkle: { position: 'absolute', right: 70, top: 46 },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: R.pill, paddingHorizontal: 9, paddingVertical: 5, minHeight: 24 },
    pillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
    title: { color: '#FFFFFF', fontSize: 19, lineHeight: 24, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.18)', textShadowRadius: 6 },
    bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
    icons: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    mini: { width: 30, height: 30, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
    more: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
    play: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: S.md, ...SHADOW.sm },
    rowIcon: { width: 46, height: 46, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    rowTitle: { color: C.text, fontSize: 15, fontWeight: '900' },
    rowSub: { color: C.muted, fontSize: 12.5, marginTop: 1 },
    sheetHero: { padding: S.lg, gap: 6, borderRadius: R.xl, minHeight: 140 },
    close: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.22)', alignItems: 'center', justifyContent: 'center' },
    sheetTitle: { color: '#FFFFFF', fontSize: 23, lineHeight: 29, fontWeight: '900', marginTop: S.sm },
    sheetTag: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
    why: { flexDirection: 'row', gap: 10, backgroundColor: C.accentSoft, borderRadius: R.md, padding: S.md },
    whyText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 20 },
    step: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    stepNum: { width: 18, color: C.muted, fontSize: 14, fontWeight: '900', textAlign: 'center' },
    stepIcon: { width: 44, height: 44, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    stepName: { color: C.text, fontSize: 15, fontWeight: '800' },
    stepSub: { color: C.muted, fontSize: 12 },
    stepTarget: { color: C.link, fontSize: 14, fontWeight: '900' },
  }),
);
