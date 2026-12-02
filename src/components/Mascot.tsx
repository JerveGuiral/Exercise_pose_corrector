/**
 * Pip 2.0: a round, squishy coach buddy with soft gradients, sparkly eyes that blink,
 * an idle "breathing" bounce, five moods and outfits that unlock as you level up.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { AvatarStyle } from '../core/models';
import { type Head, type Look, lookFromAccessory } from '../core/wardrobe';
import type { Accessory } from '../core/xp';
import { pipLook } from '../services/pip';
import { prefersReducedMotion } from '../theme';

export type MascotMood = 'happy' | 'proud' | 'coaching' | 'cheer' | 'sleepy';

type Palette = { halo: string; light: string; body: string; dark: string; belly: string; band: string };

const PALETTES: Record<AvatarStyle, Palette> = {
  teal: { halo: '#DCF7F1', light: '#5EEAD4', body: '#14B8A6', dark: '#0F8F80', belly: '#CCFBF1', band: '#FF7A59' },
  coral: { halo: '#FFE7E4', light: '#FDA4AF', body: '#FB7185', dark: '#E11D48', belly: '#FFE4E6', band: '#14B8A6' },
  sky: { halo: '#E0F2FE', light: '#7DD3FC', body: '#38BDF8', dark: '#0284C7', belly: '#E0F2FE', band: '#FFB547' },
  amber: { halo: '#FEF3C7', light: '#FCD34D', body: '#F59E0B', dark: '#D97706', belly: '#FEF3C7', band: '#8B5CF6' },
  grape: { halo: '#EDE9FE', light: '#C4B5FD', body: '#8B5CF6', dark: '#6D28D9', belly: '#EDE9FE', band: '#FBBF24' },
  midnight: { halo: '#E0E7FF', light: '#818CF8', body: '#3B3F8F', dark: '#262A6B', belly: '#C7D2FE', band: '#F472B6' },
  gold: { halo: '#FEF9C3', light: '#FDE68A', body: '#EAB308', dark: '#A16207', belly: '#FEF9C3', band: '#EF4444' },
  lime: { halo: '#ECFCCB', light: '#BEF264', body: '#84CC16', dark: '#4D7C0F', belly: '#F7FEE7', band: '#F97316' },
  rose: { halo: '#FFE4E6', light: '#FDA4AF', body: '#F43F5E', dark: '#BE123C', belly: '#FFF1F2', band: '#FACC15' },
};

const INK = '#1E2A44';
const BLUSH = '#FF7BA6';
const GOLD = '#FFC93C';

/** Random natural blink every 2.5–5 s. */
function useBlink(enabled: boolean): boolean {
  enabled = enabled && !prefersReducedMotion();
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setClosed(true);
        t = setTimeout(() => {
          setClosed(false);
          loop();
        }, 140);
      }, 2500 + Math.random() * 2500);
    };
    loop();
    return () => clearTimeout(t);
  }, [enabled]);
  return closed;
}

/** Gentle idle bounce so Pip always feels alive. */
function useBreath(enabled: boolean, speed = 1) {
  enabled = enabled && !prefersReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) {
      v.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1100 / speed, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 1100 / speed, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enabled, v, speed]);
  return v;
}

const svgId = (raw: string) => raw.replace(/[^a-zA-Z0-9_-]/g, '');

/** Eyes, brows, cheeks and mouth for a face centred on (cx, cy). */
function Face({ cx, cy, mood, blink, shades }: { cx: number; cy: number; mood: MascotMood; blink: boolean; shades: boolean }) {
  const ex = 9.5; // eye offset from centre
  const closedEyes = mood === 'proud' || mood === 'sleepy' || blink;
  return (
    <G>
      {/* cheeks */}
      <Ellipse cx={cx - 15} cy={cy + 6} rx={5} ry={3.2} fill={BLUSH} opacity={0.9} />
      <Ellipse cx={cx + 15} cy={cy + 6} rx={5} ry={3.2} fill={BLUSH} opacity={0.9} />

      {shades ? (
        <G>
          <Rect x={cx - 17} y={cy - 6} width={14} height={9} rx={4} fill={INK} />
          <Rect x={cx + 3} y={cy - 6} width={14} height={9} rx={4} fill={INK} />
          <Path d={`M${cx - 3} ${cy - 3} L${cx + 3} ${cy - 3}`} stroke={INK} strokeWidth={2} />
          <Path d={`M${cx - 14} ${cy - 4} L${cx - 10} ${cy - 1}`} stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={0.7} />
          <Path d={`M${cx + 6} ${cy - 4} L${cx + 10} ${cy - 1}`} stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={0.7} />
        </G>
      ) : closedEyes ? (
        mood === 'sleepy' || (blink && mood !== 'proud') ? (
          <G>
            <Path d={`M${cx - ex - 4} ${cy} Q${cx - ex} ${cy + 3.5} ${cx - ex + 4} ${cy}`} stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none" />
            <Path d={`M${cx + ex - 4} ${cy} Q${cx + ex} ${cy + 3.5} ${cx + ex + 4} ${cy}`} stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none" />
          </G>
        ) : (
          <G>
            {/* happy ^ ^ */}
            <Path d={`M${cx - ex - 4.5} ${cy + 1.5} Q${cx - ex} ${cy - 5} ${cx - ex + 4.5} ${cy + 1.5}`} stroke={INK} strokeWidth={2.8} strokeLinecap="round" fill="none" />
            <Path d={`M${cx + ex - 4.5} ${cy + 1.5} Q${cx + ex} ${cy - 5} ${cx + ex + 4.5} ${cy + 1.5}`} stroke={INK} strokeWidth={2.8} strokeLinecap="round" fill="none" />
          </G>
        )
      ) : (
        <G>
          <Ellipse cx={cx - ex} cy={cy} rx={4.6} ry={5.6} fill={INK} />
          <Ellipse cx={cx + ex} cy={cy} rx={4.6} ry={5.6} fill={INK} />
          <Circle cx={cx - ex + 1.6} cy={cy - 2.2} r={1.8} fill="#FFFFFF" />
          <Circle cx={cx + ex + 1.6} cy={cy - 2.2} r={1.8} fill="#FFFFFF" />
          <Circle cx={cx - ex - 1.6} cy={cy + 2} r={0.9} fill="#FFFFFF" />
          <Circle cx={cx + ex - 1.6} cy={cy + 2} r={0.9} fill="#FFFFFF" />
        </G>
      )}

      {mood === 'coaching' && !shades && (
        <G>
          <Path d={`M${cx - ex - 5} ${cy - 9} L${cx - ex + 4} ${cy - 7}`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
          <Path d={`M${cx + ex + 5} ${cy - 9} L${cx + ex - 4} ${cy - 7}`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
        </G>
      )}

      {/* mouth */}
      {mood === 'proud' || mood === 'cheer' ? (
        <G>
          <Path d={`M${cx - 6} ${cy + 7} Q${cx} ${cy + 16} ${cx + 6} ${cy + 7} Z`} fill={INK} />
          <Ellipse cx={cx} cy={cy + 11.5} rx={3} ry={1.8} fill="#FF6B8A" />
        </G>
      ) : mood === 'sleepy' ? (
        <Ellipse cx={cx} cy={cy + 9} rx={2.4} ry={2} fill={INK} />
      ) : (
        <Path d={`M${cx - 5} ${cy + 7.5} Q${cx} ${cy + 12.5} ${cx + 5} ${cy + 7.5}`} stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none" />
      )}
    </G>
  );
}

function Sparkle({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  return <Path d={`M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3} Z`} fill={color} />;
}

/** Headwear drawn over the top of Pip's head (head top ≈ y 22, centred on x 50). */
function Headwear({ head, p }: { head: Head; p: Palette }) {
  if (head === 'none') return null;
  if (head === 'crown') {
    return (
      <G>
        <Path d="M34 24 L36 10 L43 18 L50 7 L57 18 L64 10 L66 24 Z" fill={GOLD} stroke="#E0A100" strokeWidth={1.2} strokeLinejoin="round" />
        <Circle cx={50} cy={16} r={2.2} fill="#FF6B8A" />
        <Circle cx={39.5} cy={19} r={1.6} fill="#7DD3FC" />
        <Circle cx={60.5} cy={19} r={1.6} fill="#7DD3FC" />
      </G>
    );
  }
  // Sweatband, plus a star clip when chosen.
  return (
    <G>
      <Path d="M24 33 Q50 24 76 33 L76 39.5 Q50 30.5 24 39.5 Z" fill={p.band} />
      <Path d="M75 34 L84 30 L82 38 Z" fill={p.band} />
      <Path d="M75 36 L83 40 L77 43 Z" fill={p.band} opacity={0.85} />
      {head === 'star' && <Sparkle x={33} y={32} s={6} color={GOLD} />}
    </G>
  );
}

export function Mascot({
  size = 64,
  mood = 'happy',
  theme = 'teal',
  animated = true,
  accessory,
  look,
}: {
  size?: number;
  mood?: MascotMood;
  theme?: AvatarStyle;
  animated?: boolean;
  /** A single legacy outfit (gift previews). */
  accessory?: Accessory;
  /** A full look; defaults to the one chosen in Pip's wardrobe. */
  look?: Look;
}) {
  const lk = look ?? (accessory ? lookFromAccessory(accessory) : pipLook());
  const p = PALETTES[theme];
  const id = svgId(useId());
  const blink = useBlink(animated);
  const breath = useBreath(animated, mood === 'cheer' ? 2.2 : 1);
  const wave = useRef(new Animated.Value(0)).current;
  const armsUp = mood === 'cheer';
  const shades = lk.shades;

  useEffect(() => {
    if (!animated || armsUp || prefersReducedMotion()) {
      wave.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1800),
        Animated.timing(wave, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(wave, { toValue: -1, duration: 260, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(wave, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(wave, { toValue: 0, duration: 240, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animated, armsUp, wave]);

  const scaleY = breath.interpolate({ inputRange: [0, 1], outputRange: [1, mood === 'cheer' ? 1.06 : 1.035] });
  const translateY = breath.interpolate({ inputRange: [0, 1], outputRange: [0, mood === 'cheer' ? -size * 0.06 : -size * 0.015] });
  // Waving arm pivots at the shoulder (viewBox 26, 60 on a 100 box).
  const px = ((26 - 50) / 100) * size;
  const py = ((60 - 50) / 100) * size;
  const waveDeg = wave.interpolate({ inputRange: [-1, 1], outputRange: ['-18deg', '22deg'] });

  return (
    <View style={{ width: size, height: size }}>
      {/* halo + sparkles stay still */}
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`h${id}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={p.halo} stopOpacity={1} />
            <Stop offset="1" stopColor={p.halo} stopOpacity={0.35} />
          </RadialGradient>
        </Defs>
        <Circle cx={50} cy={52} r={47} fill={`url(#h${id})`} />
        {(mood === 'proud' || mood === 'cheer') && (
          <G>
            <Sparkle x={13} y={22} s={6} color={GOLD} />
            <Sparkle x={88} y={30} s={4.5} color={p.band} />
            <Sparkle x={84} y={78} s={3.5} color={GOLD} />
          </G>
        )}
        {mood === 'sleepy' && (
          <G>
            <Path d="M74 14 h7 l-7 8 h7" stroke={INK} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.6} />
            <Path d="M84 4 h5 l-5 6 h5" stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.45} />
          </G>
        )}
      </Svg>

      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY }, { scaleY }] }]}>
        {/* back layer: cape, feet, right arm */}
        <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          {lk.cape && <Path d="M28 44 Q50 52 72 44 L80 86 Q50 94 20 86 Z" fill="#EF4444" />}
          <Ellipse cx={39} cy={88} rx={8} ry={4.5} fill={p.dark} />
          <Ellipse cx={61} cy={88} rx={8} ry={4.5} fill={p.dark} />
          {armsUp ? (
            <Path d="M74 58 Q84 44 82 30" stroke={p.dark} strokeWidth={9} strokeLinecap="round" fill="none" />
          ) : (
            <Path d="M74 60 Q84 66 80 75" stroke={p.dark} strokeWidth={9} strokeLinecap="round" fill="none" />
          )}
          {armsUp && <Circle cx={82} cy={28} r={5.5} fill={p.belly} />}
        </Svg>

        {/* left arm: waves, or raised when cheering */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { transform: [{ translateX: px }, { translateY: py }, { rotate: waveDeg }, { translateX: -px }, { translateY: -py }] }]}
        >
          <Svg width={size} height={size} viewBox="0 0 100 100">
            {armsUp ? (
              <Path d="M26 58 Q16 44 18 30" stroke={p.dark} strokeWidth={9} strokeLinecap="round" fill="none" />
            ) : (
              <Path d="M26 60 Q14 52 16 38" stroke={p.dark} strokeWidth={9} strokeLinecap="round" fill="none" />
            )}
            <Circle cx={armsUp ? 18 : 16} cy={armsUp ? 28 : 36} r={5.5} fill={p.belly} />
          </Svg>
        </Animated.View>

        {/* body + face */}
        <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={p.light} />
              <Stop offset="1" stopColor={p.body} />
            </LinearGradient>
          </Defs>
          <Path d="M50 18 C72 18 80 36 80 56 C80 76 68 88 50 88 C32 88 20 76 20 56 C20 36 28 18 50 18 Z" fill={`url(#b${id})`} />
          <Ellipse cx={50} cy={70} rx={16} ry={12} fill={p.belly} opacity={0.55} />
          <Ellipse cx={36} cy={30} rx={7} ry={4} fill="#FFFFFF" opacity={0.45} transform="rotate(-25 36 30)" />
          <Headwear head={lk.head} p={p} />
          <Face cx={50} cy={50} mood={mood} blink={blink} shades={shades} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Pip peeking around the right edge of the camera view, like a character peeking around a wall.
 * Uses Pip's real egg-shaped body (no separate head, so he never reads as another animal),
 * a soft "door frame" on the right, and BOTH hands curling around the frame edge at face and
 * belly height. Only the body leans in and out; the hands keep gripping the edge.
 * The view is `size` wide and `size × 1.375` tall.
 */
export function PeekingMascot({
  size = 68,
  mood = 'happy',
  theme = 'teal',
  animated = true,
  accessory,
  look,
}: {
  size?: number;
  mood?: MascotMood;
  theme?: AvatarStyle;
  animated?: boolean;
  /** A single legacy outfit (gift previews). */
  accessory?: Accessory;
  /** A full look; defaults to the one chosen in Pip's wardrobe. */
  look?: Look;
}) {
  const lk = look ?? (accessory ? lookFromAccessory(accessory) : pipLook());
  const p = PALETTES[theme];
  const id = svgId(useId());
  const blink = useBlink(animated);
  const lean = useBreath(animated, 0.55);
  const height = Math.round(size * 1.375);

  // Body leans out from behind the frame and back, with a curious tilt.
  const translateX = lean.interpolate({ inputRange: [0, 1], outputRange: [size * 0.08, -size * 0.02] });
  const tilt = lean.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '-9deg'] });

  /** Four fingers wrapping around the frame edge, top finger at `y`. */
  const hand = (y: number) => (
    <G>
      <Rect x={63} y={y - 1} width={16} height={26} rx={8} fill={p.dark} />
      {[0, 1, 2, 3].map((i) => (
        <Rect key={i} x={58} y={y + i * 6.2} width={16} height={6.6} rx={3.3} fill={p.light} stroke={p.dark} strokeWidth={1.2} />
      ))}
    </G>
  );

  return (
    <View style={{ width: size, height, overflow: 'hidden' }}>
      {/* Pip's egg body, behind the frame (same shapes as the main mascot) */}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX }, { rotate: tilt }] }]}>
        <Svg width={size} height={height} viewBox="0 0 80 110">
          <Defs>
            <LinearGradient id={`pb${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={p.light} />
              <Stop offset="1" stopColor={p.body} />
            </LinearGradient>
          </Defs>
          <G transform="translate(-11 -6) scale(1.15)">
            <Ellipse cx={39} cy={88} rx={8} ry={4.5} fill={p.dark} />
            <Path d="M50 18 C72 18 80 36 80 56 C80 76 68 88 50 88 C32 88 20 76 20 56 C20 36 28 18 50 18 Z" fill={`url(#pb${id})`} />
            <Ellipse cx={42} cy={70} rx={15} ry={11} fill={p.belly} opacity={0.55} />
            <Ellipse cx={34} cy={30} rx={7} ry={4} fill="#FFFFFF" opacity={0.45} transform="rotate(-25 34 30)" />
            <Headwear head={lk.head} p={p} />
            <Face cx={38} cy={50} mood={mood} blink={blink} shades={lk.shades} />
          </G>
        </Svg>
      </Animated.View>

      {/* the frame edge and the two hands gripping it (static) */}
      <Svg width={size} height={height} viewBox="0 0 80 110" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={`pf${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.18" stopColor="#FFFFFF" stopOpacity={0.95} />
            <Stop offset="0.82" stopColor="#FFFFFF" stopOpacity={0.95} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={66} y={0} width={24} height={110} rx={7} fill={`url(#pf${id})`} />
        {hand(40)}
        {hand(74)}
      </Svg>
    </View>
  );
}
