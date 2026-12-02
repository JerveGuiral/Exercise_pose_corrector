import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import type { SessionRecord } from '../core/models';
import { exerciseById } from '../core/exercises';
import { formatDuration } from '../core/models';
import { C, R, S, SHADOW, T, scoreColor, tabular, tintFor, prefersReducedMotion, themed } from '../theme';
import { ExerciseIcon } from './ExerciseIcon';
import { Text } from './Text';

/** Small section label. With `icon`, shows a tinted icon chip in front (sections are easier to scan). */
export function Caption({
  children,
  color,
  icon,
  iconColor,
}: {
  children: React.ReactNode;
  color?: string;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  iconColor?: string;
}) {
  const label = (
    <Text style={[s.caption, color ? { color } : null]} numberOfLines={1}>
      {String(children).toUpperCase()}
    </Text>
  );
  if (!icon) return label;
  return (
    <View style={s.captionRow}>
      <View style={[s.captionIcon, { backgroundColor: (iconColor ?? C.accent) + '1F' }]}>
        <MaterialCommunityIcons name={icon} size={14} color={iconColor ?? C.accent} />
      </View>
      {label}
    </View>
  );
}

/**
 * Card with a soft diagonal gradient and decorative bubbles, for hero sections and tiles.
 * Native gradient (expo-linear-gradient): drawn by the GPU in one pass, with no layout
 * measuring or SVG work, so lists of these scroll smoothly.
 */
export const GradientCard = React.memo(function GradientCard({
  from,
  to,
  children,
  style,
  bubbles = true,
}: {
  from: string;
  to: string;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  bubbles?: boolean;
}) {
  return (
    <LinearGradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.gradCard, style]}>
      {bubbles && (
        <>
          <View pointerEvents="none" style={[s.bubble, { width: 116, height: 116, right: -28, top: -36, opacity: 0.1 }]} />
          <View pointerEvents="none" style={[s.bubble, { width: 68, height: 68, right: -30, bottom: -24, opacity: 0.08 }]} />
          <View pointerEvents="none" style={[s.bubble, { width: 88, height: 88, left: -26, bottom: -50, opacity: 0.07 }]} />
        </>
      )}
      {children}
    </LinearGradient>
  );
});

/**
 * A pressable that squishes slightly under your finger and springs back: the small bit of
 * physical feedback that makes cards feel alive. Runs on the native driver.
 */
export function PressableScale({
  children,
  style,
  containerStyle,
  onPress,
  scaleTo = 0.95,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  accessibilityState,
  disabled,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Style for the outer touch area (e.g. flex: 1 so equal-width tiles also get equal height). */
  containerStyle?: StyleProp<ViewStyle>;
  onPress?: () => void;
  scaleTo?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'radio' | 'checkbox' | 'link';
  accessibilityState?: { selected?: boolean; checked?: boolean; disabled?: boolean };
  disabled?: boolean;
}) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x: number) => {
    if (prefersReducedMotion()) return;
    Animated.spring(v, { toValue: x, useNativeDriver: true, speed: 40, bounciness: x === 1 ? 10 : 0 }).start();
  };
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      style={containerStyle}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState}
    >
      <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Pops in with a little overshoot (for icons, badges and picks). */
export function PopIn({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, delay, useNativeDriver: true, friction: 5, tension: 140 }).start();
  }, [v, delay]);
  if (prefersReducedMotion()) return <View style={style}>{children}</View>;
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  return <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale }] }]}>{children}</Animated.View>;
}

/** Smooth 60fps fade + upward slide entrance for cards and sections. */
export function FadeSlideIn({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 300,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim, delay]);
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  // Reduced motion: show content straight away, no slide.
  if (prefersReducedMotion()) return <View style={style}>{children}</View>;
  return <Animated.View style={[style, { opacity: anim, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

export function StatTile({
  label,
  value,
  color,
  bg,
  icon,
  small,
}: {
  label: string;
  value: string;
  color?: string;
  bg?: string;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  small?: boolean;
}) {
  return (
    <View style={[s.stat, small && s.statSmall, bg ? { backgroundColor: bg } : null]}>
      <View style={s.statHead}>
        {icon && <MaterialCommunityIcons name={icon} size={small ? 13 : 14} color={color ?? C.muted} />}
        <Caption color={color && small ? color : undefined}>{label}</Caption>
      </View>
      <Text style={[small ? s.statValueSmall : s.statValue, tabular, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

export type ConfirmAction = {
  label: string;
  variant?: 'primary' | 'outline' | 'danger';
  onPress: () => void;
};

/** Clean, elevated dialog with spring entrance replacing plain OS alerts. */
export function ConfirmModal({
  visible,
  icon = 'help-circle-outline',
  iconColor = C.accent,
  iconBg = C.accentSoft,
  title,
  message,
  actions,
  onClose,
}: {
  visible: boolean;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  iconColor?: string;
  iconBg?: string;
  title: string;
  message: string;
  actions: ConfirmAction[];
  onClose: () => void;
}) {
  const scale = useRef(new Animated.Value(0.9)).current;
  useEffect(() => {
    if (visible) {
      scale.setValue(0.9);
      Animated.spring(scale, { toValue: 1, friction: 6, tension: 130, useNativeDriver: true }).start();
    }
  }, [visible, scale]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Animated.View style={[s.modalCard, { transform: [{ scale }] }]}>
          <Pressable style={{ width: '100%', alignItems: 'center', gap: 10 }} onPress={() => {}}>
            <View style={[s.modalIcon, { backgroundColor: iconBg }]}>
              <MaterialCommunityIcons name={icon} size={28} color={iconColor} />
            </View>
            <Text style={s.modalTitle}>{title}</Text>
            <Text style={s.modalMsg}>{message}</Text>
            <View style={s.modalActions}>
              {actions.map((a) => {
                const isDanger = a.variant === 'danger';
                const isPrimary = a.variant === 'primary';
                return (
                  <Pressable
                    key={a.label}
                    onPress={a.onPress}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      s.modalBtn,
                      isPrimary ? s.modalBtnPrimary : isDanger ? s.modalBtnDanger : s.modalBtnOutline,
                      pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
                    ]}
                  >
                    <Text style={[s.modalBtnText, { color: isPrimary || isDanger ? '#fff' : C.text }]}>{a.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

type ButtonProps = {
  label?: string;
  sublabel?: string;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  onPress: () => void;
  variant?: 'primary' | 'outline';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function Button({ label, sublabel, icon, onPress, variant = 'primary', disabled, style, accessibilityLabel }: ButtonProps) {
  const primary = variant === 'primary';
  const fg = primary ? C.accentInk : C.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label ?? sublabel}
      style={({ pressed }) => [
        s.btn,
        primary ? s.btnPrimary : s.btnOutline,
        !label && sublabel && s.btnCompact,
        !label && !sublabel && s.btnIcon,
        (pressed || disabled) && { opacity: disabled ? 0.38 : 0.9, transform: disabled ? undefined : [{ scale: 0.965 }] },
        style,
      ]}
    >
      {sublabel && !label ? (
        <View style={s.compactCol}>
          {icon && <MaterialCommunityIcons name={icon} size={20} color={fg} />}
          <Text style={[s.sublabel, { color: C.muted }]} numberOfLines={1}>
            {sublabel}
          </Text>
        </View>
      ) : (
        <>
          {icon && <MaterialCommunityIcons name={icon} size={20} color={fg} />}
          {label && <Text style={[s.btnText, { color: fg }]}>{label}</Text>}
        </>
      )}
    </Pressable>
  );
}

export function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={s.header}>
      {onBack && (
        <Pressable
          onPress={onBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.75, transform: [{ scale: 0.95 }] }]}
        >
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Pressable>
      )}
      <Text style={s.headerTitle}>{title}</Text>
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

/** Bars for each rep's score (0–100), colored by quality. */
export function RepBars({ scores, height = 40, max = 30 }: { scores: number[]; height?: number; max?: number }) {
  const shown = scores.slice(-max);
  return (
    <View style={[s.bars, { height }]}>
      {shown.map((v, i) => (
        <View key={i} style={[s.bar, { height: Math.max(3, (height * v) / 100), backgroundColor: scoreColor(v) }]} />
      ))}
    </View>
  );
}

/** Line chart of form scores over sessions, oldest on the left. */
export function TrendChart({ scores, width, height = 140 }: { scores: number[]; width: number; height?: number }) {
  if (scores.length < 2 || width <= 0) return null;
  const left = 28, top = 8, bottom = 6;
  const w = width - left - 8, h = height - top - bottom;
  const pts = scores.map((v, i) => [left + (w * i) / (scores.length - 1), top + h * (1 - v / 100)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${top + h} L${pts[0][0].toFixed(1)},${top + h} Z`;
  const last = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      {[0, 50, 100].map((v) => {
        const y = top + h * (1 - v / 100);
        return (
          <React.Fragment key={v}>
            <Line x1={left} x2={width} y1={y} y2={y} stroke={C.line} strokeWidth={1} />
            <SvgText x={0} y={y + 4} fill={C.muted} fontSize={10}>
              {v}
            </SvgText>
          </React.Fragment>
        );
      })}
      <Path d={area} fill={C.accent} fillOpacity={0.15} />
      <Path d={line} stroke={C.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      <Circle cx={last[0]} cy={last[1]} r={5} fill={scoreColor(scores[scores.length - 1])} />
    </Svg>
  );
}

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Selectable pill (filters, options). */
export function Chip({
  label,
  selected,
  onPress,
  icon,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [s.chip, selected && s.chipOn, pressed && { transform: [{ scale: 0.95 }] }]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
    >
      {icon && <MaterialCommunityIcons name={icon} size={15} color={selected ? C.accentInk : C.muted} />}
      <Text style={[s.chipText, selected && { color: C.accentInk }]}>{label}</Text>
    </Pressable>
  );
}

/** − value + control with 48px targets, long-press repeat and screen-reader adjustable role. */
export function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  format,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  label: string;
  format?: (v: number) => string;
}) {
  const latest = useRef(value);
  latest.current = value;
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const bump = (dir: 1 | -1) => {
    const next = clamp(latest.current + dir * step);
    if (next !== latest.current) {
      latest.current = next;
      onChange(next);
    }
  };
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const shown = format ? format(value) : String(value);

  const btn = (dir: 1 | -1) => {
    const enabled = dir < 0 ? value - step >= min : value + step <= max;
    return (
      <Pressable
        disabled={!enabled}
        onPress={() => bump(dir)}
        onLongPress={() => {
          stop();
          timer.current = setInterval(() => bump(dir), 90);
        }}
        onPressOut={stop}
        delayLongPress={350}
        accessibilityLabel={`${dir < 0 ? 'Decrease' : 'Increase'} ${label}`}
        accessibilityRole="button"
        style={({ pressed }) => [s.stepBtn, !enabled && { opacity: 0.35 }, pressed && enabled && { opacity: 0.7, transform: [{ scale: 0.94 }] }]}
      >
        <MaterialCommunityIcons name={dir < 0 ? 'minus' : 'plus'} size={20} color={enabled ? C.text : C.muted} />
      </Pressable>
    );
  };

  return (
    <View
      style={s.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: shown }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(ev) => bump(ev.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      {btn(-1)}
      <Text style={[s.stepValue, tabular]}>{shown}</Text>
      {btn(1)}
    </View>
  );
}

/** Circular progress (0..1) with optional centre content. */
export function ProgressRing({
  progress,
  size = 96,
  stroke = 8,
  color = C.accent,
  track = C.panel2,
  children,
  accessibilityLabel,
}: {
  progress: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
  accessibilityLabel?: string;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {p > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={circ * (1 - p)}
            strokeLinecap="round"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
  icon,
  iconColor,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  iconColor?: string;
}) {
  return (
    <View style={s.sectionHead}>
      <Caption icon={icon} iconColor={iconColor}>
        {title}
      </Caption>
      {action && onAction && (
        <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button" accessibilityLabel={action}>
          <Text style={s.sectionAction}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  onAction,
  art,
}: {
  icon?: IconName;
  title: string;
  message: string;
  action?: string;
  onAction?: () => void;
  art?: React.ReactNode;
}) {
  return (
    <Card style={s.empty}>
      {art ??
        (icon && (
          <View style={s.emptyIcon}>
            <MaterialCommunityIcons name={icon} size={30} color={C.link} />
          </View>
        ))}
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyMsg}>{message}</Text>
      {action && onAction && <Button label={action} icon="play" onPress={onAction} style={{ alignSelf: 'stretch', marginTop: 6 }} />}
    </Card>
  );
}

/** Bottom sheet with backdrop, grabber and safe-area padding. */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.sheetBackdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <SafeAreaView edges={['bottom']} style={s.sheet}>
        <View style={s.grabber} />
        {children}
      </SafeAreaView>
    </Modal>
  );
}

/** Short, self-dismissing message pill. Render <Toast/> and call show(text). */
export function useToast() {
  const [msg, setMsg] = useState<{ text: string; icon?: IconName; key: number } | null>(null);
  const show = useCallback((text: string, icon?: IconName) => setMsg({ text, icon, key: Date.now() }), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2400);
    return () => clearTimeout(t);
  }, [msg]);
  const Toast = useCallback(
    ({ bottom = 24 }: { bottom?: number }) =>
      msg ? (
        <FadeSlideIn key={msg.key} style={[s.toast, { bottom }]}>
          <View style={s.toastInner} accessibilityLiveRegion="polite" accessibilityRole="alert">
            {msg.icon && <MaterialCommunityIcons name={msg.icon} size={18} color={C.live} />}
            <Text style={s.toastText}>{msg.text}</Text>
          </View>
        </FadeSlideIn>
      ) : null,
    [msg],
  );
  return { show, Toast };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function SessionRow({ record, onPress }: { record: SessionRecord; onPress?: () => void }) {
  const e = exerciseById(record.exerciseId);
  const amount =
    e.kind === 'reps'
      ? `${record.amount} reps`
      : `${formatDuration(record.amount * 1000)} ${e.kind === 'hold' ? 'held' : 'tracked'}`;
  const d = new Date(record.date);
  const when = `${MONTHS[d.getMonth()]} ${d.getDate()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [s.row, pressed && onPress && { opacity: 0.9, transform: [{ scale: 0.985 }] }]}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${record.exerciseName}, ${when}, ${amount}, form score ${record.score ?? 'not scored'}`}
    >
      <View style={[s.rowIcon, { backgroundColor: tintFor(e.id).bg }]}>
        <ExerciseIcon id={e.id} size={24} color={tintFor(e.id).ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{record.exerciseName}</Text>
        <Text style={s.rowSub} numberOfLines={2}>
          {when} · {amount}
          {record.topFaults[0] ? ` · ${record.topFaults[0]}` : ''}
        </Text>
      </View>
      <Text style={[s.rowScore, tabular, { color: scoreColor(record.score) }]}>{record.score ?? '–'}</Text>
    </Pressable>
  );
}

const s = themed(() => StyleSheet.create({
  caption: { fontSize: 12, letterSpacing: 0.6, fontWeight: '800', color: C.muted, flexShrink: 1 },
  captionRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  captionIcon: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  gradCard: { borderRadius: R.xxl, overflow: 'hidden' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF' },
  stat: { flex: 1, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 12, gap: 4, ...SHADOW.sm },
  statSmall: { backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 8, ...SHADOW.sm },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statValue: { fontSize: 24, fontWeight: '800', color: C.text },
  statValueSmall: { fontSize: 18, fontWeight: '800', color: C.text },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, backgroundColor: C.panel, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, ...SHADOW.sm },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent, ...SHADOW.accent },
  chipText: { color: C.muted, fontWeight: '700', fontSize: 13 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
  stepValue: { minWidth: 48, textAlign: 'center', color: C.text, fontSize: 17, fontWeight: '800' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionAction: { color: C.link, fontSize: 13, fontWeight: '800' },
  empty: { alignItems: 'center', gap: S.sm, padding: S.xxl, ...SHADOW.md },
  emptyIcon: { width: 60, height: 60, borderRadius: R.xl, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { ...T.headline, fontSize: 19, textAlign: 'center' },
  emptyMsg: { color: C.muted, textAlign: 'center', lineHeight: 20 },
  sheetBackdrop: { flex: 1, backgroundColor: C.backdrop },
  sheet: { backgroundColor: C.panel, borderTopLeftRadius: R.xxl, borderTopRightRadius: R.xxl, paddingHorizontal: S.xl, paddingTop: 10, paddingBottom: 18, ...SHADOW.lg },
  grabber: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: C.line, marginBottom: 14 },
  toast: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  toastInner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.ink, borderRadius: R.pill, paddingHorizontal: 16, paddingVertical: 10, maxWidth: '90%', ...SHADOW.lg },
  toastText: { color: C.onDark, fontSize: 14, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: C.backdrop, alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 360, backgroundColor: C.panel, borderRadius: 24, borderWidth: 1, borderColor: C.line, padding: 22, alignItems: 'center', ...SHADOW.lg },
  modalIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  modalTitle: { color: C.text, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  modalMsg: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 6 },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%', marginTop: 4 },
  modalBtn: { flex: 1, minWidth: 92, minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  modalBtnPrimary: { backgroundColor: C.accent, ...SHADOW.accent },
  modalBtnDanger: { backgroundColor: C.bad },
  modalBtnOutline: { backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line },
  modalBtnText: { fontSize: 14, fontWeight: '800' },
  card: { backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: 16, ...SHADOW.sm },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: R.lg, paddingHorizontal: 18, minHeight: 50 },
  btnPrimary: { backgroundColor: C.accent, ...SHADOW.accent },
  btnOutline: { borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, ...SHADOW.sm },
  btnIcon: { width: 50, paddingHorizontal: 0 },
  btnCompact: { minWidth: 54, paddingHorizontal: 10, paddingVertical: 6 },
  compactCol: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  sublabel: { color: C.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.2 },
  btnText: { fontSize: 15, fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  backBtn: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
  headerTitle: { color: C.text, fontSize: 21, fontWeight: '800' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { flex: 1, maxWidth: 14, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.panel, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 12, marginBottom: 10, ...SHADOW.sm },
  rowIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: C.text, fontWeight: '700', fontSize: 15 },
  rowSub: { color: C.muted, fontSize: 12, marginTop: 2 },
  rowScore: { fontSize: 22, fontWeight: '800' },
}));
