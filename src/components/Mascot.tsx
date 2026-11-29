import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { AvatarStyle } from '../core/models';

export type MascotMood = 'happy' | 'proud' | 'coaching';

const PALETTES: Record<AvatarStyle, { halo: string; body: string; arm: string; belly: string; band: string; foot: string }> = {
  teal: { halo: '#DDF5F1', body: '#14B8A6', arm: '#0F9D8A', belly: '#5EEAD4', band: '#FF7A59', foot: '#0B7A6C' },
  coral: { halo: '#FFE8E1', body: '#FB7185', arm: '#E11D48', belly: '#FDA4AF', band: '#0D9488', foot: '#BE123C' },
  sky: { halo: '#E0F2FE', body: '#38BDF8', arm: '#0284C7', belly: '#BAE6FD', band: '#FFB547', foot: '#0369A1' },
  amber: { halo: '#FEF3C7', body: '#F59E0B', arm: '#D97706', belly: '#FDE68A', band: '#0D9488', foot: '#B45309' },
};

/**
 * Cute posture-coach buddy ("Pip") who stays steady, smiles, and waves his hand.
 */
export function Mascot({
  size = 64,
  mood = 'happy',
  theme = 'teal',
  animated = true,
}: {
  size?: number;
  mood?: MascotMood;
  theme?: AvatarStyle;
  animated?: boolean;
}) {
  const p = PALETTES[theme];
  const showSparkle = mood === 'proud';

  const wave = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animated) {
      wave.setValue(0);
      return;
    }

    const waveLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(wave, { toValue: 1, duration: 360, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(wave, { toValue: -1, duration: 360, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(wave, { toValue: 1, duration: 340, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(wave, { toValue: 0, duration: 320, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.delay(900),
      ]),
    );
    waveLoop.start();
    return () => waveLoop.stop();
  }, [animated, wave]);

  // Pivot left arm cleanly around shoulder (viewBox 22, 44) relative to center (40, 40)
  const pivotX = ((22 - 40) / 80) * size;
  const pivotY = ((44 - 40) / 80) * size;
  const waveDeg = wave.interpolate({ inputRange: [-1, 1], outputRange: ['-16deg', '18deg'] });

  return (
    <View style={{ width: size, height: size }}>
      {/* Back layer: halo, feet, stationary right arm */}
      <Svg width={size} height={size} viewBox="0 0 80 80" style={StyleSheet.absoluteFill}>
        <Circle cx="40" cy="41" r="36" fill={p.halo} />

        {showSparkle && (
          <>
            <Path d="M14 18 L16 13 L18 18 L23 20 L18 22 L16 27 L14 22 L9 20 Z" fill="#FFB547" />
            <Path d="M64 16 L65.5 12 L67 16 L71 17.5 L67 19 L65.5 23 L64 19 L60 17.5 Z" fill={p.band} />
          </>
        )}

        <Ellipse cx="32" cy="67" rx="6" ry="3.5" fill={p.foot} />
        <Ellipse cx="48" cy="67" rx="6" ry="3.5" fill={p.foot} />
        <Path d="M58 45 Q66 50 63 57" stroke={p.arm} strokeWidth="7" strokeLinecap="round" fill="none" />
      </Svg>

      {/* Waving hand/arm layer */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [
              { translateX: pivotX },
              { translateY: pivotY },
              { rotate: waveDeg },
              { translateX: -pivotX },
              { translateY: -pivotY },
            ],
          },
        ]}
      >
        <Svg width={size} height={size} viewBox="0 0 80 80">
          <Path d="M22 44 Q12 37 14 25" stroke={p.arm} strokeWidth="7" strokeLinecap="round" fill="none" />
          <Circle cx="14" cy="24.5" r="4" fill={p.belly} />
        </Svg>
      </Animated.View>

      {/* Front layer: steady smiling body and face */}
      <Svg width={size} height={size} viewBox="0 0 80 80" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Rect x="21" y="18" width="38" height="47" rx="19" fill={p.body} />
        <Ellipse cx="40" cy="50" rx="12" ry="10" fill={p.belly} opacity={0.45} />

        <Rect x="20.5" y="25" width="39" height="6.5" rx="3.2" fill={p.band} />
        <Path d="M56 26 L63 23 L61 29 Z" fill={p.band} />

        {mood === 'proud' ? (
          <>
            <Path d="M29 38 Q32 34 35 38" stroke="#0F2933" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <Path d="M45 38 Q48 34 51 38" stroke="#0F2933" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <Circle cx="32" cy="38" r="3" fill="#0F2933" />
            <Circle cx="48" cy="38" r="3" fill="#0F2933" />
            <Circle cx="33" cy="37" r="1" fill="#FFFFFF" />
            <Circle cx="49" cy="37" r="1" fill="#FFFFFF" />
          </>
        )}

        <Ellipse cx="27" cy="42.5" rx="3.3" ry="2" fill="#FF8FA3" opacity={0.75} />
        <Ellipse cx="53" cy="42.5" rx="3.3" ry="2" fill="#FF8FA3" opacity={0.75} />

        <Path d="M34.5 42.5 Q40 48.5 45.5 42.5" stroke="#0F2933" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      </Svg>
    </View>
  );
}

/**
 * Side-edge peeking Pip for the Workout upper-right corner:
 * leans in smiling from the right edge of the phone with both hands gripping the border.
 */
export function PeekingMascot({
  size = 76,
  mood = 'happy',
  theme = 'teal',
  animated = true,
}: {
  size?: number;
  mood?: MascotMood;
  theme?: AvatarStyle;
  animated?: boolean;
}) {
  const p = PALETTES[theme];
  const peek = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animated) {
      peek.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(peek, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(peek, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animated, peek]);

  const translateX = peek.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });
  const rotate = peek.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '2deg'] });
  const height = Math.round(size * 1.15);

  return (
    <View style={{ width: size, height, overflow: 'hidden', alignItems: 'flex-end', justifyContent: 'center' }}>
      <Animated.View style={{ transform: [{ translateX }, { rotate }] }}>
        <Svg width={size} height={height} viewBox="0 0 80 96">
          {/* Leaning body peeking diagonally from the right edge (not horizontal) */}
          <G rotation={-28} origin="62, 58">
            <Rect x="32" y="18" width="42" height="60" rx="21" fill={p.body} />
            <Ellipse cx="53" cy="55" rx="13" ry="12" fill={p.belly} opacity={0.42} />

            {/* Sport headband */}
            <Rect x="31" y="25" width="44" height="7" rx="3.5" fill={p.band} />
            <Path d="M68 26 L77 23 L74 30 Z" fill={p.band} />

            {/* Upright eyes */}
            {mood === 'proud' ? (
              <>
                <Path d="M41 40 Q44 36 47 40" stroke="#0F2933" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                <Path d="M56 40 Q59 36 62 40" stroke="#0F2933" strokeWidth="2.5" strokeLinecap="round" fill="none" />
              </>
            ) : (
              <>
                <Circle cx="44" cy="40" r="3" fill="#0F2933" />
                <Circle cx="59" cy="40" r="3" fill="#0F2933" />
                <Circle cx="45" cy="39" r="1.1" fill="#FFFFFF" />
                <Circle cx="60" cy="39" r="1.1" fill="#FFFFFF" />
              </>
            )}

            {/* Rosy cheeks + happy smile */}
            <Ellipse cx="39" cy="44.5" rx="3.1" ry="2" fill="#FF8FA3" opacity={0.75} />
            <Ellipse cx="64" cy="44.5" rx="3.1" ry="2" fill="#FF8FA3" opacity={0.75} />
            <Path d="M46.5 45 Q51.5 51 56.5 45" stroke="#0F2933" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </G>

          {/* Two cute paws gripping the right screen edge */}
          <Rect x="64" y="34" width="18" height="12" rx="6" fill={p.arm} />
          <Circle cx="68" cy="40" r="4.5" fill={p.belly} />
          <Rect x="64" y="62" width="18" height="12" rx="6" fill={p.arm} />
          <Circle cx="68" cy="68" r="4.5" fill={p.belly} />
        </Svg>
      </Animated.View>
    </View>
  );
}
