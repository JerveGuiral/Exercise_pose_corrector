import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { AvatarStyle } from '../core/models';
import { type Gift, triggerLabel } from '../core/rewards';
import { C, R, S, SHADOW, T, prefersReducedMotion, themed } from '../theme';
import { Confetti } from './Confetti';
import { Sparkle } from './ExerciseTile';
import { Mascot } from './Mascot';
import { Text } from './Text';
import { Button } from './ui';

const GOLD = '#FFC83D';
const BURST = 10;

/**
 * A gift box for reaching a level or streak: it drops in and wiggles, shakes when you tap it,
 * the lid pops off with a flash, light rays and sparkles, and the prize springs out to claim.
 * Every animation runs on the native driver so it stays smooth.
 */
export function GiftReveal({
  gift,
  avatar,
  haptics,
  onClaim,
  onWear,
}: {
  gift: Gift | null;
  avatar: AvatarStyle;
  haptics: boolean;
  onClaim: (g: Gift) => void;
  /** For colour and outfit gifts: claim and put it on Pip right away. */
  onWear?: (g: Gift) => void;
}) {
  if (!gift) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => onClaim(gift)}>
      <Scene key={gift.id} gift={gift} avatar={avatar} haptics={haptics} onClaim={onClaim} onWear={onWear} />
    </Modal>
  );
}

function Scene({ gift, avatar, haptics, onClaim, onWear }: { gift: Gift; avatar: AvatarStyle; haptics: boolean; onClaim: (g: Gift) => void; onWear?: (g: Gift) => void }) {
  const reduced = prefersReducedMotion();
  const [phase, setPhase] = useState<'idle' | 'opening' | 'open'>('idle');
  const enter = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const wiggle = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const lid = useRef(new Animated.Value(0)).current;
  const boxOut = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const prize = useRef(new Animated.Value(0)).current;
  const rays = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const idleLoop = useRef<Animated.CompositeAnimation | null>(null);
  const raysLoop = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => () => raysLoop.current?.stop(), []);

  useEffect(() => {
    if (reduced) return;
    Animated.spring(enter, { toValue: 1, friction: 6, tension: 55, useNativeDriver: true }).start();
    idleLoop.current = Animated.parallel([
      Animated.loop(
        Animated.sequence([
          Animated.delay(900),
          Animated.timing(wiggle, { toValue: 1, duration: 90, useNativeDriver: true }),
          Animated.timing(wiggle, { toValue: -1, duration: 120, useNativeDriver: true }),
          Animated.timing(wiggle, { toValue: 1, duration: 120, useNativeDriver: true }),
          Animated.timing(wiggle, { toValue: 0, duration: 90, useNativeDriver: true }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(float, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(float, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ),
    ]);
    idleLoop.current.start();
    return () => idleLoop.current?.stop();
  }, [reduced, enter, wiggle, float]);

  const open = () => {
    if (phase !== 'idle') return;
    if (haptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    idleLoop.current?.stop();
    if (reduced) {
      lid.setValue(1);
      boxOut.setValue(1);
      prize.setValue(1);
      rays.setValue(1);
      setPhase('open');
      return;
    }
    setPhase('opening');
    const shake = [1, -1, 1, -1, 1, -1, 0].map((v) => Animated.timing(wiggle, { toValue: v * 1.6, duration: 55, useNativeDriver: true }));
    Animated.sequence([
      Animated.sequence(shake),
      Animated.parallel([
        Animated.timing(lid, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(flash, { toValue: 1, duration: 520, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(burst, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(120),
          Animated.timing(boxOut, { toValue: 1, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]),
        Animated.sequence([Animated.delay(200), Animated.spring(prize, { toValue: 1, friction: 5, tension: 70, useNativeDriver: true })]),
      ]),
    ]).start(() => setPhase('open'));
    raysLoop.current = Animated.loop(Animated.timing(rays, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true }));
    raysLoop.current.start();
    if (haptics) setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 420);
  };

  const claim = (wear: boolean) => {
    if (haptics) Haptics.selectionAsync().catch(() => {});
    (wear && onWear ? onWear : onClaim)(gift);
  };

  const rot = wiggle.interpolate({ inputRange: [-2, 2], outputRange: ['-12deg', '12deg'] });
  const sparks = useMemo(() => Array.from({ length: BURST }, (_, i) => (i / BURST) * Math.PI * 2 + (i % 2 ? 0.2 : 0)), []);
  const shown = phase !== 'idle';

  return (
    <View style={s.root}>
      <Animated.View style={[StyleSheet.absoluteFill, s.backdrop, { opacity: enter }]} />
      {shown && <Confetti count={60} />}

      <View style={s.stage}>
        {/* Light rays behind the prize */}
        <Animated.View
          pointerEvents="none"
          style={[
            s.rays,
            {
              opacity: prize.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
              transform: [{ rotate: rays.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
            },
          ]}
        >
          <Rays />
        </Animated.View>

        {/* Flash */}
        <Animated.View
          pointerEvents="none"
          style={[
            s.flash,
            {
              opacity: flash.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
              transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [0.2, 3.2] }) }],
            },
          ]}
        />

        {/* Sparkle burst */}
        {sparks.map((a, i) => (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[
              s.spark,
              {
                opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                transform: [
                  { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * (120 + (i % 3) * 30)] }) },
                  { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(a) * (120 + (i % 3) * 30)] }) },
                  { scale: burst.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 1.2, 0.6] }) },
                ],
              },
            ]}
          >
            <Sparkle size={i % 2 ? 18 : 26} color={i % 3 ? GOLD : '#FFFFFF'} opacity={1} />
          </Animated.View>
        ))}

        {/* The prize */}
        <Animated.View
          pointerEvents="none"
          style={[s.prize, { opacity: prize, transform: [{ scale: prize.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }]}
        >
          <Prize gift={gift} avatar={avatar} />
        </Animated.View>

        {/* The box */}
        <Pressable onPress={open} disabled={shown} accessibilityRole="button" accessibilityLabel="Open your gift" style={s.boxHit}>
          <Animated.View
            style={{
              opacity: boxOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
              transform: [
                { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-420, 0] }) },
                { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
                { rotate: rot },
                { scale: boxOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }) },
              ],
            }}
          >
            <View style={s.box}>
              <LinearGradient colors={[C.accent, C.accentDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.boxBody}>
                <View style={s.ribbonV} />
                <View style={s.shine} />
              </LinearGradient>
              <Animated.View
                style={[
                  s.lidWrap,
                  {
                    opacity: lid.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
                    transform: [
                      { translateY: lid.interpolate({ inputRange: [0, 1], outputRange: [0, -190] }) },
                      { translateX: lid.interpolate({ inputRange: [0, 1], outputRange: [0, -40] }) },
                      { rotate: lid.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-38deg'] }) },
                    ],
                  },
                ]}
              >
                <View style={[s.bow, s.bowL]} />
                <View style={[s.bow, s.bowR]} />
                <View style={s.knot} />
                <LinearGradient colors={['#8B6CFF', C.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.lid}>
                  <View style={s.ribbonLid} />
                </LinearGradient>
              </Animated.View>
            </View>
          </Animated.View>
        </Pressable>
      </View>

      <View style={s.footer}>
        <Animated.View style={{ opacity: enter, alignItems: 'center', gap: 6 }}>
          <View style={s.pill}>
            <MaterialCommunityIcons name={gift.trigger.kind === 'level' ? 'star-four-points' : 'fire'} size={14} color={C.xpOn} />
            <Text style={s.pillText}>{triggerLabel(gift.trigger).toUpperCase()} REWARD</Text>
          </View>
          <Text style={s.title} accessibilityLiveRegion="polite">
            {phase === 'idle' ? 'You earned a gift!' : gift.name}
          </Text>
          <Text style={s.sub}>{phase === 'idle' ? 'Tap the box to open it' : gift.text}</Text>
        </Animated.View>
        {phase === 'idle' ? (
          <Button label="Open gift" icon="gift-open-outline" onPress={open} style={{ alignSelf: 'stretch' }} />
        ) : (
          <Animated.View style={{ opacity: prize, alignSelf: 'stretch', gap: S.sm }}>
            {gift.reward.kind !== 'title' && onWear ? (
              <>
                <Button label="Wear it now" icon="palette" onPress={() => claim(true)} />
                <Button label="Claim" variant="outline" onPress={() => claim(false)} />
              </>
            ) : (
              <Button label="Claim" icon="check-decagram" onPress={() => claim(false)} />
            )}
          </Animated.View>
        )}
      </View>
    </View>
  );
}

function Prize({ gift, avatar }: { gift: Gift; avatar: AvatarStyle }) {
  const r = gift.reward;
  if (r.kind === 'color') return <Mascot size={150} mood="cheer" theme={r.value} />;
  if (r.kind === 'outfit') return <Mascot size={150} mood="proud" theme={avatar} accessory={r.value} />;
  return (
    <View style={{ alignItems: 'center', gap: S.sm }}>
      <LinearGradient colors={['#FFD866', '#F5A300']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.medal}>
        <MaterialCommunityIcons name="medal" size={64} color="#7A4A00" />
      </LinearGradient>
      <View style={s.titlePill}>
        <Text style={s.titlePillText}>{r.value}</Text>
      </View>
    </View>
  );
}

function Rays() {
  const n = 14;
  const d = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const w = Math.PI / n / 1.6;
    const p = (ang: number) => `${200 + Math.cos(ang) * 200} ${200 + Math.sin(ang) * 200}`;
    return `M200 200 L${p(a - w)} L${p(a + w)} Z`;
  }).join(' ');
  return (
    <Svg width={400} height={400} viewBox="0 0 400 400">
      <Path d={d} fill="#FFFFFF" opacity={0.16} />
    </Svg>
  );
}

const s = themed(() =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'center' },
    backdrop: { backgroundColor: 'rgba(12,8,36,0.94)' },
    stage: { height: 340, alignItems: 'center', justifyContent: 'center' },
    rays: { position: 'absolute', width: 400, height: 400 },
    flash: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: '#FFFFFF' },
    spark: { position: 'absolute' },
    prize: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
    boxHit: { alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
    box: { width: 172, height: 160, alignItems: 'center', justifyContent: 'flex-end' },
    boxBody: { width: 150, height: 112, borderRadius: 18, alignItems: 'center', overflow: 'hidden', ...SHADOW.lg },
    ribbonV: { position: 'absolute', top: 0, bottom: 0, width: 28, backgroundColor: GOLD },
    shine: { position: 'absolute', left: 14, top: 12, width: 18, height: 60, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.22)' },
    lidWrap: { position: 'absolute', top: 6, width: 172, alignItems: 'center' },
    lid: { width: 172, height: 42, borderRadius: 14, alignItems: 'center', overflow: 'hidden', ...SHADOW.md },
    ribbonLid: { position: 'absolute', top: 0, bottom: 0, width: 28, backgroundColor: GOLD },
    bow: { position: 'absolute', top: -26, width: 46, height: 32, borderRadius: 16, borderWidth: 8, borderColor: GOLD },
    bowL: { left: 42, transform: [{ rotate: '-24deg' }] },
    bowR: { right: 42, transform: [{ rotate: '24deg' }] },
    knot: { position: 'absolute', top: -14, width: 22, height: 22, borderRadius: 11, backgroundColor: '#F5A300', zIndex: 2 },
    medal: { width: 130, height: 130, borderRadius: 65, alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: '#FFF3C4' },
    titlePill: { backgroundColor: '#FFFFFF', borderRadius: R.pill, paddingHorizontal: 18, paddingVertical: 8 },
    titlePillText: { color: '#4A2E00', fontSize: 18, fontWeight: '900' },
    footer: { paddingHorizontal: S.xl, gap: S.lg, alignItems: 'center', marginTop: S.md },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.xp, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 5 },
    pillText: { color: C.xpOn, fontSize: 11.5, fontWeight: '900', letterSpacing: 0.6 },
    title: { ...T.display, color: '#FFFFFF', textAlign: 'center', fontSize: 28 },
    sub: { color: 'rgba(255,255,255,0.88)', fontSize: 15, lineHeight: 21, textAlign: 'center', maxWidth: 320, fontWeight: '600' },
  }),
);
