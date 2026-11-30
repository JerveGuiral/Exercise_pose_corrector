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

export const Text = forwardRef<RNText, TextProps>(function Text({ style, ...rest }, ref) {
  return <RNText ref={ref} {...rest} style={withFont(style)} />;
});

export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput({ style, ...rest }, ref) {
  return <RNTextInput ref={ref} {...rest} style={withFont(style)} />;
});

export const AnimatedText = Animated.createAnimatedComponent(Text);
