import React from 'react';
import { KeyboardAvoidingView, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Keeps text fields above the on-screen keyboard.
 *
 * The app draws edge-to-edge on Android, so the system no longer shrinks the window when the
 * keyboard opens (adjustResize has no effect). Padding by the keyboard's height is needed on
 * Android too, not only on iOS; the ScrollView inside then keeps the focused field in view.
 */
export function KeyboardSafe({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <KeyboardAvoidingView style={[{ flex: 1 }, style]} behavior="padding">
      {children}
    </KeyboardAvoidingView>
  );
}
