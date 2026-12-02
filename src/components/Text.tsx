/**
 * App-wide Text / TextInput that use the rounded Nunito font.
 * Android can't synthesize weights for custom fonts, so `fontWeight` picks the matching family.
 */
import React, { forwardRef } from 'react';
import { Animated, Text as RNText, TextInput as RNTextInput, StyleSheet, type TextInputProps, type TextProps } from 'react-native';

import { fontFor } from '../theme';

function withFont<S>(style: S) {
  const flat = (StyleSheet.flatten(style as never) ?? {}) as { fontFamily?: string; fontWeight?: never };
  if (flat.fontFamily) return style;
  return [style, { fontFamily: fontFor(flat.fontWeight), fontWeight: 'normal' as const }];
}

// Text grows with the phone's font size, capped so large settings don't break layouts.
const MAX_SCALE = 1.4;

export const Text = forwardRef<RNText, TextProps>(function Text({ style, maxFontSizeMultiplier = MAX_SCALE, ...rest }, ref) {
  return <RNText ref={ref} maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} style={withFont(style)} />;
});

export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput({ style, maxFontSizeMultiplier = MAX_SCALE, ...rest }, ref) {
  return <RNTextInput ref={ref} maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} style={withFont(style)} />;
});

export const AnimatedText = Animated.createAnimatedComponent(Text);
