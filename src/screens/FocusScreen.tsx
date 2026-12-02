import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useReducer } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Caption, Card, Chip, FadeSlideIn, Header, ProgressRing } from '../components/ui';
import { exerciseById } from '../core/exercises';
import { ROUTINES, describeStep } from '../core/routines';
import { useNav } from '../navigation';
import { cancelFocusEnd, scheduleFocusEnd } from '../services/reminders';
import { C, R, S, T, tabular, themed } from '../theme';
import { Text } from '../components/Text';

type Phase = 'idle' | 'focus' | 'break';
type Preset = { focus: number; rest: number; label: string };

const PRESETS: Preset[] = [
  { focus: 25, rest: 5, label: '25 / 5' },
  { focus: 45, rest: 10, label: '45 / 10' },
  { focus: 50, rest: 10, label: '50 / 10' },
];

/** Kept outside React so the timer survives switching screens. */
const timer = {
  phase: 'idle' as Phase,
  preset: PRESETS[0],
  endAt: 0,
  pausedLeftMs: null as number | null,
  cycles: 0,
};

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Pomodoro-style focus timer for students and desk workers. Each break nudges you into a
 * 2-minute camera-coached posture reset instead of scrolling your phone.
 */
export function FocusScreen() {
  const nav = useNav();
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const t = setInterval(() => {
      if (timer.phase !== 'idle' && timer.pausedLeftMs == null && Date.now() >= timer.endAt) advance();
      rerender();
    }, 500);
    return () => clearInterval(t);
  }, []);

  const lengthMs = (p: Phase) => (p === 'break' ? timer.preset.rest : timer.preset.focus) * 60000;

  const begin = (p: 'focus' | 'break') => {
    timer.phase = p;
    timer.endAt = Date.now() + lengthMs(p);
    timer.pausedLeftMs = null;
    scheduleFocusEnd(timer.endAt, p).catch(() => {});
    rerender();
  };

  /** Focus → break → focus … */
  const advance = () => {
    if (timer.phase === 'focus') {
      timer.cycles++;
      begin('break');
    } else {
      begin('focus');
    }
  };

  const pause = () => {
    timer.pausedLeftMs = Math.max(0, timer.endAt - Date.now());
    cancelFocusEnd().catch(() => {});
    rerender();
  };

  const resume = () => {
    if (timer.pausedLeftMs == null) return;
    timer.endAt = Date.now() + timer.pausedLeftMs;
    timer.pausedLeftMs = null;
    scheduleFocusEnd(timer.endAt, timer.phase === 'break' ? 'break' : 'focus').catch(() => {});
    rerender();
  };

  const stop = () => {
    timer.phase = 'idle';
    timer.pausedLeftMs = null;
    cancelFocusEnd().catch(() => {});
    rerender();
  };

  const left = timer.phase === 'idle' ? lengthMs('focus') : (timer.pausedLeftMs ?? timer.endAt - Date.now());
  const total = timer.phase === 'idle' ? 1 : lengthMs(timer.phase);
  const progress = timer.phase === 'idle' ? 0 : 1 - left / total;
  const onBreak = timer.phase === 'break';
  const paused = timer.pausedLeftMs != null;
  const routine = ROUTINES.break;

  const startReset = () =>
    nav.push({ name: 'workout', exerciseId: routine.steps[0].exerciseId, run: { routine, index: 0 } });

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header title="Focus timer" onBack={nav.back} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn>
          <Card style={s.timerCard}>
            <Caption color={onBreak ? C.good : C.accent}>{timer.phase === 'idle' ? 'Ready to focus' : onBreak ? 'Break' : 'Focus'}</Caption>
            <ProgressRing
              progress={progress}
              size={220}
              stroke={14}
              color={onBreak ? C.good : C.accent}
              accessibilityLabel={`${timer.phase === 'idle' ? 'Not started' : onBreak ? 'Break' : 'Focus'}, ${fmt(left)} left${paused ? ', paused' : ''}`}
            >
              <Text style={[s.time, tabular]}>{fmt(left)}</Text>
              <Text style={s.sub}>{paused ? 'Paused' : timer.phase === 'idle' ? `${timer.preset.focus} min focus` : `Block ${timer.cycles + (onBreak ? 0 : 1)}`}</Text>
            </ProgressRing>

            {timer.phase === 'idle' ? (
              <>
                <View style={s.presets}>
                  {PRESETS.map((p) => (
                    <Chip
                      key={p.label}
                      label={p.label}
                      selected={timer.preset === p}
                      onPress={() => {
                        timer.preset = p;
                        rerender();
                      }}
                      accessibilityLabel={`${p.focus} minutes focus, ${p.rest} minutes break`}
                    />
                  ))}
                </View>
                <Button label="Start focusing" icon="play" onPress={() => begin('focus')} style={{ alignSelf: 'stretch' }} />
              </>
            ) : (
              <View style={s.controls}>
                <Button label={paused ? 'Resume' : 'Pause'} icon={paused ? 'play' : 'pause'} onPress={paused ? resume : pause} style={{ flex: 1 }} />
                <Button label={onBreak ? 'Skip break' : 'Break now'} icon="skip-next" variant="outline" onPress={advance} style={{ flex: 1 }} />
                <Button icon="stop" variant="outline" onPress={stop} accessibilityLabel="Stop timer" />
              </View>
            )}
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={60}>
          <View style={[s.breakCard, onBreak && s.breakCardOn]}>
            <View style={s.breakHead}>
              <MaterialCommunityIcons name="human-handsup" size={26} color={onBreak ? C.accentInk : C.accent} />
              <View style={{ flex: 1 }}>
                <Text style={[T.headline, onBreak && { color: C.accentInk }]}>{onBreak ? 'Break time! Reset your posture' : 'Every break: a 2-minute posture reset'}</Text>
                <Text style={[s.muted, onBreak && { color: 'rgba(255,255,255,0.9)' }]}>
                  {routine.steps.map((x) => `${exerciseById(x.exerciseId).name} ${describeStep(x)}`).join(' · ')}
                </Text>
              </View>
            </View>
            {onBreak && <Button label="Start the reset" icon="play" variant="outline" onPress={startReset} />}
          </View>
        </FadeSlideIn>

        <Text style={s.note}>I'll send a notification when each block ends, even if you leave the app.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.md },
  timerCard: { alignItems: 'center', gap: S.lg, paddingVertical: S.xxl },
  time: { color: C.text, fontSize: 52, fontWeight: '900' },
  sub: { color: C.muted, fontSize: 14, fontWeight: '700' },
  presets: { flexDirection: 'row', gap: S.sm },
  controls: { flexDirection: 'row', gap: S.sm, alignSelf: 'stretch' },
  breakCard: { backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: S.lg, gap: S.md },
  breakCardOn: { backgroundColor: C.accent, borderColor: C.accent },
  breakHead: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  muted: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  note: { color: C.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
}));
