/**
 * Listens for voice commands during a workout (opt-in, off by default).
 * Matching is a short phrase list (core/voice.ts); speech heard while Pip is talking is ignored
 * so the coach's own voice can't trigger commands. Recognition restarts itself after Android's
 * silence timeouts.
 */
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';

import { VOICE_HINTS, type VoiceCommand, parseCommand } from '../core/voice';

export function voiceAvailable(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/** Asks for microphone + speech permission. Returns whether voice commands can be used. */
export async function requestVoicePermission(): Promise<boolean> {
  try {
    const r = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

const COOLDOWN_MS = 1500;

/**
 * Hook for the workout screen. `isBusy` returns true while Pip is speaking.
 * Returns whether the mic is currently listening (for an on-screen indicator).
 */
export function useVoiceCommands(enabled: boolean, onCommand: (c: VoiceCommand) => void, isBusy: () => boolean): { listening: boolean } {
  const [listening, setListening] = useState(false);
  const active = useRef(false);
  const lastAt = useRef(0);
  const handler = useRef(onCommand);
  handler.current = onCommand;
  const busy = useRef(isBusy);
  busy.current = isBusy;
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const listen = useCallback(() => {
    if (!active.current) return;
    try {
      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        continuous: true,
        contextualStrings: VOICE_HINTS,
        addsPunctuation: false,
        androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 1500 },
      });
    } catch {
      // Not available on this device; the hands-up gesture and buttons still work.
    }
  }, []);

  const restartSoon = useCallback(
    (ms: number) => {
      if (restartTimer.current) clearTimeout(restartTimer.current);
      restartTimer.current = setTimeout(listen, ms);
    },
    [listen],
  );

  useEffect(() => {
    if (!enabled) return;
    active.current = true;
    ExpoSpeechRecognitionModule.getPermissionsAsync()
      .then((p) => p.granted && listen())
      .catch(() => {});
    return () => {
      active.current = false;
      if (restartTimer.current) clearTimeout(restartTimer.current);
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // already stopped
      }
      setListening(false);
    };
  }, [enabled, listen]);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    if (active.current) restartSoon(400);
  });
  useSpeechRecognitionEvent('error', (e) => {
    setListening(false);
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      active.current = false; // permission gone: stop trying
      return;
    }
    if (active.current && e.error !== 'aborted') restartSoon(1000);
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (!active.current || busy.current()) return;
    const cmd = parseCommand(e.results[0]?.transcript ?? '');
    if (!cmd) return;
    const now = Date.now();
    if (now - lastAt.current < COOLDOWN_MS) return;
    lastAt.current = now;
    handler.current(cmd);
  });

  return { listening };
}
