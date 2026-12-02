import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';

import type { Signal } from '../core/engine';

/** Spoken coaching and haptics, throttled so it never nags. */
export class Coach {
  voice: boolean;
  haptics: boolean;
  private lastAt = 0;
  /** Rough end time of the current speech, so voice commands can ignore Pip's own voice. */
  private busyUntil = 0;
  private lastMsg = '';

  constructor(voice: boolean, haptics: boolean) {
    this.voice = voice;
    this.haptics = haptics;
  }

  say = (msg: string, force = false): void => {
    if (!this.voice || !msg) return;
    const now = Date.now();
    const since = now - this.lastAt;
    if (!force && (since < 2200 || (msg === this.lastMsg && since < 7000))) return;
    this.lastAt = now;
    this.lastMsg = msg;
    Speech.stop();
    this.busyUntil = now + 600 + msg.length * 70;
    Speech.speak(msg, { language: 'en-US', rate: 1.0 });
  };

  signal = (s: Signal): void => {
    if (!this.haptics) return;
    switch (s) {
      case 'clean':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'faulty':
      case 'partial':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
      case 'setDone':
      case 'workoutDone':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
    }
  };

  /** True while Pip is (probably) still talking. */
  isSpeaking = (): boolean => Date.now() < this.busyUntil;

  stop(): void {
    Speech.stop();
  }
}
