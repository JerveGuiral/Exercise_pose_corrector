import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { AvatarStyle } from '../core/models';
import { C, R, S, SHADOW, themed } from '../theme';
import { giftForColor, triggerLabel, unlockedColors } from '../core/rewards';
import { useClaimedGifts } from '../services/gifts';
import { Mascot } from './Mascot';
import { Text } from './Text';
import { GradientCard, PopIn, PressableScale } from './ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/**
 * A big, friendly answer card for quizzes and settings. Selected cards fill their icon with the
 * accent gradient and pop a check mark in, so the choice is obvious without relying on colour.
 */
export function OptionCard({
  icon,
  title,
  sub,
  selected,
  onPress,
  multi,
}: {
  icon?: string;
  title: string;
  sub?: string;
  selected: boolean;
  onPress: () => void;
  multi?: boolean;
}) {
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      style={[s.option, selected && s.optionOn]}
    >
      {icon ? (
        selected ? (
          <GradientCard from={C.accent} to={C.accentDeep} style={s.icon} bubbles={false}>
            <MaterialCommunityIcons name={icon as IconName} size={24} color={C.accentInk} />
          </GradientCard>
        ) : (
          <View style={[s.icon, s.iconOff]}>
            <MaterialCommunityIcons name={icon as IconName} size={24} color={C.link} />
          </View>
        )
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.title}>{title}</Text>
        {sub ? <Text style={s.sub}>{sub}</Text> : null}
      </View>
      {selected ? (
        <PopIn>
          <View style={[s.mark, s.markOn, !multi && s.round]}>
            <MaterialCommunityIcons name="check" size={16} color={C.accentInk} />
          </View>
        </PopIn>
      ) : (
        <View style={[s.mark, !multi && s.round]} />
      )}
    </PressableScale>
  );
}

/** Compact square choice (minutes per session, days per week). */
export function TileChoice({ title, sub, selected, onPress, label }: { title: string; sub?: string; selected: boolean; onPress: () => void; label?: string }) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label ?? (sub ? `${title}, ${sub}` : title)}
      containerStyle={{ flex: 1 }}
      style={[s.tile, selected && s.tileOn]}
    >
      <Text style={[s.tileTitle, selected && { color: C.accentInk }]} numberOfLines={1} adjustsFontSizeToFit>
        {title}
      </Text>
      {sub ? (
        <Text style={[s.tileSub, selected && { color: C.accentInk }]} numberOfLines={2}>
          {sub}
        </Text>
      ) : null}
    </PressableScale>
  );
}

export const AVATARS: ReadonlyArray<{ id: AvatarStyle; label: string; swatch: string }> = [
  { id: 'teal', label: 'Mint', swatch: '#14B8A6' },
  { id: 'coral', label: 'Coral', swatch: '#FB7185' },
  { id: 'sky', label: 'Sky', swatch: '#38BDF8' },
  { id: 'amber', label: 'Sunny', swatch: '#F59E0B' },
  { id: 'grape', label: 'Grape', swatch: '#8B5CF6' },
  { id: 'midnight', label: 'Midnight', swatch: '#3B3F8F' },
  { id: 'lime', label: 'Lime', swatch: '#84CC16' },
  { id: 'gold', label: 'Golden', swatch: '#EAB308' },
  { id: 'rose', label: 'Rose', swatch: '#F43F5E' },
];

/** Pip in the chosen colour, with swatches underneath. Pip pops when you change colour. */
export function AvatarPicker({ value, onChange, size = 96 }: { value: AvatarStyle; onChange: (a: AvatarStyle) => void; size?: number }) {
  const colors = unlockedColors(useClaimedGifts());
  return (
    <View style={s.avatarWrap}>
      <PopIn key={value}>
        <Mascot size={size} mood="happy" theme={value} />
      </PopIn>
      <View style={s.swatches}>
        {AVATARS.map((a) => {
          const on = value === a.id;
          if (!colors.includes(a.id)) {
            const g = giftForColor(a.id);
            return (
              <View key={a.id} style={[s.swatch, s.swatchLocked]} accessible accessibilityLabel={`${a.label} Pip, locked. Unlocks at ${g ? triggerLabel(g.trigger) : 'a milestone'}`}>
                <View style={[s.swatchDot, { backgroundColor: a.swatch, opacity: 0.45 }]}>
                  <MaterialCommunityIcons name="lock" size={13} color="#FFFFFF" />
                </View>
                <Text style={s.swatchText}>{g ? (g.trigger.kind === 'level' ? `Lv ${g.trigger.n}` : `${g.trigger.n}🔥`) : a.label}</Text>
              </View>
            );
          }
          return (
            <PressableScale
              key={a.id}
              onPress={() => onChange(a.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${a.label} Pip`}
              style={[s.swatch, on && s.swatchOn]}
            >
              <View style={[s.swatchDot, { backgroundColor: a.swatch }]}>{on && <MaterialCommunityIcons name="check" size={14} color="#FFFFFF" />}</View>
              <Text style={[s.swatchText, on && { color: C.text }]}>{a.label}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const s = themed(() =>
  StyleSheet.create({
    option: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 2, borderColor: C.line, paddingHorizontal: S.lg, paddingVertical: 14, minHeight: 72, ...SHADOW.sm },
    optionOn: { borderColor: C.accent, backgroundColor: C.accentSoft },
    icon: { width: 48, height: 48, borderRadius: R.lg, alignItems: 'center', justifyContent: 'center' },
    iconOff: { backgroundColor: C.accentSoft },
    title: { color: C.text, fontSize: 16, fontWeight: '800' },
    sub: { color: C.muted, fontSize: 13.5, lineHeight: 19 },
    mark: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: C.panel3, alignItems: 'center', justifyContent: 'center' },
    markOn: { backgroundColor: C.accent, borderColor: C.accent },
    round: { borderRadius: 13 },
    tile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 2, borderColor: C.line, paddingVertical: 12, paddingHorizontal: 4, minHeight: 64, ...SHADOW.sm },
    tileOn: { backgroundColor: C.accent, borderColor: C.accent, ...SHADOW.accent },
    tileTitle: { color: C.text, fontSize: 18, fontWeight: '900' },
    tileSub: { color: C.muted, fontSize: 12, fontWeight: '700', textAlign: 'center' },
    avatarWrap: { alignItems: 'center', gap: S.md },
    swatches: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
    swatch: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel, borderRadius: R.pill, borderWidth: 2, borderColor: C.line, paddingLeft: 5, paddingRight: 12, paddingVertical: 5, minHeight: 40 },
    swatchOn: { borderColor: C.accent, backgroundColor: C.accentSoft },
    swatchLocked: { borderStyle: 'dashed', backgroundColor: C.panel2 },
    swatchDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
    swatchText: { color: C.muted, fontSize: 13, fontWeight: '800' },
  }),
);
