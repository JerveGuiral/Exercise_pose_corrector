import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Exercise, ExerciseKind } from '../core/exercises';
import { C, R, SHADOW, themed, tintFor } from '../theme';
import { ExerciseIcon } from './ExerciseIcon';
import { Text } from './Text';
import { GradientCard, PressableScale } from './ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const KIND_ICON: Record<ExerciseKind, IconName> = { reps: 'repeat', hold: 'timer-outline', monitor: 'eye-outline' };
export const LEVEL_LABEL = ['', 'Easy', 'Medium', 'Hard'] as const;

/** Four-point sparkle, the little "shine" on tiles and cards. */
export function Sparkle({ size = 14, color = '#FFFFFF', opacity = 0.85 }: { size?: number; color?: string; opacity?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0 Z" fill={color} opacity={opacity} />
    </Svg>
  );
}

/** Difficulty as 3 dots (filled = level), with a text label for screen readers. */
export function LevelDots({ level, color = '#FFFFFF', dim = 'rgba(255,255,255,0.35)' }: { level: number; color?: string; dim?: string }) {
  return (
    <View style={s.dots} accessible accessibilityLabel={`Difficulty: ${LEVEL_LABEL[level] ?? 'Easy'}`}>
      {[1, 2, 3].map((i) => (
        <View key={i} style={[s.dot, { backgroundColor: i <= level ? color : dim }]} />
      ))}
    </View>
  );
}

/**
 * Exercise card for the library grid: a colourful illustrated top (category gradient, glow and
 * sparkle behind a big pictogram) over a clean white footer with the name and target.
 */
export function ExerciseTile({ exercise: e, target, forYou, onPress }: { exercise: Exercise; target: string; forYou?: boolean; onPress: () => void }) {
  const t = tintFor(e.id);
  return (
    <PressableScale
      onPress={onPress}
      style={s.tile}
      accessibilityLabel={`${e.name}, ${t.label}, ${LEVEL_LABEL[e.level ?? 1]}, ${target}${forYou ? ', recommended for you' : ''}`}
    >
      <GradientCard from={t.grad[0]} to={t.grad[1]} style={s.art}>
        <View style={s.halo} />
        <ExerciseIcon id={e.id} size={62} color="#FFFFFF" />
        <View style={s.sparkleA}>
          <Sparkle size={14} />
        </View>
        <View style={s.sparkleB}>
          <Sparkle size={8} opacity={0.6} />
        </View>
        <View style={s.levelPill}>
          <LevelDots level={e.level ?? 1} />
        </View>
        {forYou && (
          <View style={s.forYou}>
            <MaterialCommunityIcons name="heart" size={11} color={t.grad[1]} />
            <Text style={[s.forYouText, { color: t.grad[1] }]}>For you</Text>
          </View>
        )}
      </GradientCard>
      <View style={s.body}>
        <Text style={s.title} numberOfLines={1}>
          {e.name}
        </Text>
        <View style={s.subRow}>
          <MaterialCommunityIcons name={KIND_ICON[e.kind]} size={13} color={t.ink} />
          <Text style={[s.sub, { color: t.ink }]} numberOfLines={1}>
            {target}
          </Text>
        </View>
        {e.muscles ? (
          <Text style={s.muscles} numberOfLines={1}>
            {e.muscles}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

const s = themed(() =>
  StyleSheet.create({
    tile: { backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, overflow: 'hidden', ...SHADOW.md },
    art: { height: 116, borderRadius: 0, alignItems: 'center', justifyContent: 'center' },
    halo: { position: 'absolute', width: 86, height: 86, borderRadius: 43, backgroundColor: 'rgba(255,255,255,0.16)' },
    sparkleA: { position: 'absolute', right: 16, bottom: 18 },
    sparkleB: { position: 'absolute', left: 22, bottom: 26 },
    levelPill: { position: 'absolute', left: 10, top: 10, backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: R.pill, paddingHorizontal: 7, paddingVertical: 5 },
    forYou: { position: 'absolute', right: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#FFFFFF', borderRadius: R.pill, paddingHorizontal: 7, paddingVertical: 3 },
    forYouText: { fontSize: 10.5, fontWeight: '900' },
    dots: { flexDirection: 'row', gap: 3 },
    dot: { width: 6, height: 6, borderRadius: 3 },
    body: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 3 },
    title: { color: C.text, fontSize: 15.5, fontWeight: '900' },
    subRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    sub: { fontSize: 12.5, fontWeight: '800', flexShrink: 1 },
    muscles: { color: C.muted, fontSize: 12, fontWeight: '600' },
  }),
);
