import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission } from 'react-native-vision-camera';

import { type Facing, PoseCamera, type PoseFrame } from '../camera/PoseCamera';
import { SkeletonOverlay } from '../camera/SkeletonOverlay';
import { Mascot, PeekingMascot } from '../components/Mascot';
import { Button, Caption, ConfirmModal, RepBars, StatTile } from '../components/ui';
import { type Tone, WorkoutEngine } from '../core/engine';
import { exerciseById } from '../core/exercises';
import { decodeMoveNet } from '../core/landmarks';
import { formatDuration } from '../core/models';
import { useNav } from '../navigation';
import { Coach } from '../services/coach';
import { addSession } from '../services/storage';
import { C, SHADOW, scoreColor, tabular } from '../theme';

type Bubble = { text: string; tone: Tone };

function friendlyBanner(raw: string): string {
  if (raw.startsWith('No one detected')) return 'Step into frame so I can see you!';
  if (raw === 'Ready. Tap Start') return 'Looking good! Tap Start when ready.';
  return raw;
}

export function WorkoutScreen({ exerciseId }: { exerciseId: string }) {
  useKeepAwake();
  const nav = useNav();
  const { settings, profile } = nav;
  const exercise = exerciseById(exerciseId);

  const coach = useMemo(() => new Coach(settings.voice, settings.haptics), [settings.voice, settings.haptics]);
  const engine = useMemo(() => new WorkoutEngine(exercise, settings), [exercise, settings]);
  useEffect(() => {
    engine.onSpeak = (m, force) => coach.say(m, force);
    engine.onSignal = coach.signal;
    return () => coach.stop();
  }, [engine, coach]);

  useSyncExternalStore(engine.subscribe, engine.getVersion);
  const e = engine;

  // Camera state
  const { hasPermission, requestPermission } = useCameraPermission();
  const [asked, setAsked] = useState(false);
  const [facing, setFacing] = useState<Facing>('front');
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [closing, setClosing] = useState(false);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const [countdown, setCountdown] = useState(0);
  const [dialog, setDialog] = useState<'empty' | 'leave' | null>(null);
  const lastFrameAt = useRef<number | null>(null);

  // Anti-spam mascot chat bubble state
  const [bubble, setBubble] = useState<Bubble | null>({ text: 'Step into frame so I can see you!', tone: 'info' });
  const bubbleMeta = useRef<{ text: string; tone: Tone; shownAt: number; hiddenAt: Record<string, number> }>({
    text: 'Step into frame so I can see you!',
    tone: 'info',
    shownAt: Date.now(),
    hiddenAt: {},
  });
  const bubbleAnim = useRef(new Animated.Value(1)).current;
  const countdownAnim = useRef(new Animated.Value(1)).current;
  const countAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (e.resting || countdown > 0) {
      setBubble(null);
      return;
    }
    const text = friendlyBanner(e.banner);
    const now = Date.now();
    const meta = bubbleMeta.current;
    if (text === meta.text) return;

    const sinceShown = now - meta.shownAt;
    const minHold = e.tone === 'bad' ? 850 : 2100;
    if (sinceShown < minHold) return;

    const lastHidden = meta.hiddenAt[text] ?? 0;
    if (e.tone === 'info' && now - lastHidden < 6500) return;

    meta.text = text;
    meta.tone = e.tone;
    meta.shownAt = now;
    setBubble({ text, tone: e.tone });
  }, [e.banner, e.tone, e.resting, countdown, e.version]);

  // Auto-hide calm info/good bubbles after a few seconds so Pip doesn't spam
  useEffect(() => {
    if (!bubble) return;
    if (bubble.tone === 'bad') return;
    const ttl = bubble.tone === 'good' ? 2800 : 4500;
    const timer = setTimeout(() => {
      bubbleMeta.current.hiddenAt[bubble.text] = Date.now();
      setBubble(null);
    }, ttl);
    return () => clearTimeout(timer);
  }, [bubble]);

  useEffect(() => {
    if (!bubble) return;
    bubbleAnim.setValue(0);
    Animated.spring(bubbleAnim, { toValue: 1, friction: 6, tension: 110, useNativeDriver: true }).start();
  }, [bubble?.text, bubbleAnim]);

  useEffect(() => {
    if (countdown <= 0) return;
    countdownAnim.setValue(0.65);
    Animated.spring(countdownAnim, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, [countdown, countdownAnim]);

  useEffect(() => {
    if (e.bigNumber === '0' || e.bigNumber === '0:00') return;
    countAnim.setValue(1.16);
    Animated.spring(countAnim, { toValue: 1, friction: 5, tension: 130, useNativeDriver: true }).start();
  }, [e.bigNumber, countAnim]);

  const toggleMascotBubble = () => {
    if (bubble) {
      bubbleMeta.current.hiddenAt[bubble.text] = Date.now();
      setBubble(null);
    } else {
      const text = friendlyBanner(e.banner);
      bubbleMeta.current.text = text;
      bubbleMeta.current.tone = e.tone;
      bubbleMeta.current.shownAt = Date.now();
      setBubble({ text, tone: e.tone });
    }
  };

  useEffect(() => {
    if (!hasPermission && !asked) {
      setAsked(true);
      requestPermission();
    }
  }, [hasPermission, asked, requestPermission]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      const active = st === 'active';
      setAppActive(active);
      if (!active && engine.counting) engine.pause();
    });
    return () => sub.remove();
  }, [engine]);

  const onPose = useCallback(
    (f: PoseFrame) => {
      if (closing) return;
      const now = Date.now();
      const dt = lastFrameAt.current == null ? 33 : now - lastFrameAt.current;
      lastFrameAt.current = now;
      if (f.frameWidth !== frame.w || f.frameHeight !== frame.h) setFrame({ w: f.frameWidth, h: f.frameHeight });
      engine.process(decodeMoveNet(f.keypoints, f.frameWidth, f.frameHeight), dt);
    },
    [engine, closing, frame.w, frame.h],
  );

  // ---------------------------------------------------------------- session

  const saveAndFinish = useCallback(async () => {
    if (closing) return;
    setClosing(true);
    engine.pause();
    const record = engine.toRecord();
    await addSession(record);
    nav.replace({ name: 'summary', record });
  }, [closing, engine, nav]);

  const finish = useCallback(() => {
    if (closing) return;
    if (!engine.hasProgress) {
      setDialog('empty');
      return;
    }
    saveAndFinish();
  }, [closing, engine, saveAndFinish]);

  useEffect(() => {
    if (e.finished && !closing) saveAndFinish();
  }, [e.finished, closing, saveAndFinish, e.version]);

  const leave = useCallback(() => {
    if (!engine.hasProgress) {
      setClosing(true);
      nav.back();
      return;
    }
    setDialog('leave');
  }, [engine, nav]);

  useEffect(() => {
    nav.setBackGuard(() => {
      leave();
      return true;
    });
    return () => nav.setBackGuard(null);
  }, [nav, leave]);

  const toggleStart = useCallback(async () => {
    if (engine.counting) {
      engine.pause();
      return;
    }
    if (!engine.hasProgress) {
      for (const n of [3, 2, 1]) {
        setCountdown(n);
        coach.say(String(n), true);
        await new Promise((r) => setTimeout(r, 900));
      }
      setCountdown(0);
      coach.say('Go', true);
    }
    engine.start();
  }, [engine, coach]);

  // ---------------------------------------------------------------- render

  if (!hasPermission) {
    return (
      <SafeAreaView style={[s.screen, s.center]}>
        <Mascot size={76} mood="coaching" theme={profile.avatar} />
        <Text style={s.permTitle}>Camera access needed</Text>
        <Text style={s.permText}>Posture Pal uses your camera to track body keypoints on-device. No video is saved.</Text>
        <Button label="Allow camera" onPress={() => (asked ? Linking.openSettings() : requestPermission())} />
        <Button label="Go back" variant="outline" onPress={() => nav.back()} />
      </SafeAreaView>
    );
  }

  type MetricItem = {
    label: string;
    value: string;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    color?: string;
    bg?: string;
  };

  const stats: MetricItem[] =
    exercise.kind === 'reps'
      ? [
          {
            label: 'Form',
            value: e.averageScore == null ? '–' : `${e.averageScore}%`,
            icon: 'shield-check-outline',
            color: scoreColor(e.averageScore),
            bg: e.averageScore == null ? C.panel2 : e.averageScore >= 85 ? C.goodSoft : e.averageScore >= 70 ? C.warnSoft : C.badSoft,
          },
          {
            label: 'Clean',
            value: String(e.cleanReps),
            icon: 'check-circle-outline',
            color: e.cleanReps > 0 ? C.good : C.text,
            bg: e.cleanReps > 0 ? C.goodSoft : C.panel2,
          },
          {
            label: 'Partial',
            value: String(e.partials),
            icon: 'alert-circle-outline',
            color: e.partials > 0 ? C.warn : C.muted,
            bg: e.partials > 0 ? C.warnSoft : C.panel2,
          },
          { label: 'Time', value: formatDuration(e.activeMs), icon: 'timer-outline', color: C.text, bg: C.panel2 },
        ]
      : exercise.kind === 'hold'
        ? [
            {
              label: 'Form',
              value: e.goodPercent == null ? '–' : `${e.goodPercent}%`,
              icon: 'shield-check-outline',
              color: scoreColor(e.goodPercent),
              bg: e.goodPercent == null ? C.panel2 : e.goodPercent >= 85 ? C.goodSoft : C.warnSoft,
            },
            { label: 'Best', value: formatDuration(e.bestStreakMs), icon: 'trophy-outline', color: C.accent, bg: C.accentSoft },
            {
              label: 'Breaks',
              value: String(e.breaks),
              icon: 'pause-circle-outline',
              color: e.breaks > 0 ? C.warn : C.muted,
              bg: e.breaks > 0 ? C.warnSoft : C.panel2,
            },
            { label: 'Time', value: formatDuration(e.activeMs), icon: 'timer-outline', color: C.text, bg: C.panel2 },
          ]
        : [
            {
              label: 'Good',
              value: e.goodPercent == null ? '–' : `${e.goodPercent}%`,
              icon: 'human-handsup',
              color: scoreColor(e.goodPercent),
              bg: e.goodPercent == null ? C.panel2 : e.goodPercent >= 85 ? C.goodSoft : C.warnSoft,
            },
            {
              label: 'Alerts',
              value: String(e.breaks),
              icon: 'bell-outline',
              color: e.breaks > 0 ? C.warn : C.muted,
              bg: e.breaks > 0 ? C.warnSoft : C.panel2,
            },
            { label: 'Tracked', value: formatDuration(e.goodMs + e.badMs), icon: 'timer-outline', color: C.text, bg: C.panel2 },
            {
              label: 'Calib.',
              value: e.ctx.postureBaseline === undefined ? 'Off' : 'On',
              icon: 'target-account',
              color: e.ctx.postureBaseline === undefined ? C.muted : C.good,
              bg: e.ctx.postureBaseline === undefined ? C.panel2 : C.goodSoft,
            },
          ];

  const poseDetected = e.points != null;
  const mascotMood = e.tone === 'good' ? 'proud' : e.tone === 'bad' ? 'coaching' : 'happy';
  const bubbleBorder = bubble?.tone === 'bad' ? C.bad : bubble?.tone === 'good' ? C.good : C.accent;
  const flaggedFaults = Object.entries(exercise.faults).filter(([id]) => e.activeFaults.has(id) || (e.tally[id] ?? 0) > 0);

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={s.stage} onLayout={(ev) => setView({ w: ev.nativeEvent.layout.width, h: ev.nativeEvent.layout.height })}>
        <PoseCamera facing={facing} isActive={appActive && !closing} onPose={onPose} />
        <SkeletonOverlay
          points={e.points}
          frameWidth={frame.w}
          frameHeight={frame.h}
          viewWidth={view.w}
          viewHeight={view.h}
          mirrored={facing === 'front'}
          highlighted={e.highlighted}
          labels={e.labels}
          showAngles={settings.showAngles}
          showNeck={exercise.kind === 'monitor'}
        />

        {/* Top: back, counter, set + pose status */}
        <View style={s.topBar} pointerEvents="box-none">
          <Pressable
            onPress={leave}
            hitSlop={10}
            accessibilityLabel="Back"
            style={({ pressed }) => [s.backCircle, pressed && { opacity: 0.75 }]}
          >
            <MaterialCommunityIcons name="arrow-left" size={22} color="#fff" />
          </Pressable>
          <View style={s.counterWrap}>
            <Animated.Text style={[s.big, tabular, { transform: [{ scale: countAnim }] }]}>{e.bigNumber}</Animated.Text>
            <Text style={s.bigLabel}>{e.bigLabel.toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }} />
          <View style={s.pill}>
            <View style={s.statusRow}>
              <View style={[s.statusDot, { backgroundColor: poseDetected ? '#4ADE80' : '#FBBF24' }]} />
              <Text style={s.statusText}>{poseDetected ? (e.counting ? 'LIVE' : 'READY') : 'FINDING'}</Text>
            </View>
            {exercise.kind !== 'monitor' && (
              <Text style={s.pillText}>
                SET <Text style={{ color: '#5EEAD4', fontWeight: '900' }}>{e.currentSet}</Text>/{settings.sets} · {e.setProgress}
              </Text>
            )}
            {exercise.kind === 'monitor' && <Text style={s.pillText}>{e.setProgress}</Text>}
          </View>
        </View>

        {exercise.kind === 'reps' && (
          <View style={s.romWrap} pointerEvents="none">
            <View style={s.rom} accessibilityLabel="Range of motion">
              <View style={[s.romFill, { height: `${Math.round(e.rom * 100)}%`, backgroundColor: e.romHit ? '#4ADE80' : '#2DD4BF' }]} />
            </View>
            <Text style={s.romLabel}>DEPTH</Text>
          </View>
        )}

        {/* Upper-right edge Peeking Mascot + anti-spam chat bubble */}
        {!e.resting && countdown === 0 && (
          <View style={s.mascotCorner} pointerEvents="box-none">
            {bubble && (
              <Animated.View
                style={[
                  s.bubbleWrap,
                  {
                    opacity: bubbleAnim,
                    transform: [
                      { translateX: bubbleAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
                      { scale: bubbleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
                    ],
                  },
                ]}
                pointerEvents="none"
              >
                <View style={[s.bubbleCard, { borderColor: bubbleBorder }, bubble.tone === 'bad' && s.bubbleBad]}>
                  <Text style={[s.bubbleText, bubble.tone === 'bad' && { color: '#9F1239' }]}>{bubble.text}</Text>
                </View>
                <View style={[s.bubbleTail, bubble.tone === 'bad' && { borderLeftColor: '#FFE4E6' }]} />
              </Animated.View>
            )}
            <Pressable
              onPress={toggleMascotBubble}
              accessibilityLabel="Toggle coaching tip"
              style={({ pressed }) => [s.peekPress, pressed && { transform: [{ scale: 0.95 }] }]}
            >
              <PeekingMascot size={68} mood={mascotMood} theme={profile.avatar} />
            </Pressable>
          </View>
        )}

        {countdown > 0 && (
          <View style={s.overlay}>
            <Caption color="#E2E8F0">Get ready</Caption>
            <Animated.Text style={[s.countdown, { transform: [{ scale: countdownAnim }] }]}>{countdown}</Animated.Text>
          </View>
        )}

        {e.resting && (
          <View style={s.overlay}>
            <Caption color="#E2E8F0">Rest</Caption>
            <Text style={[s.countdown, tabular]}>{e.restSecondsLeft}</Text>
            <Text style={{ color: '#F8FAFC', marginBottom: 16, fontSize: 15 }}>
              Next: set {e.currentSet + 1} of {settings.sets}
            </Text>
            <Button label="Skip rest" variant="outline" onPress={() => e.skipRest()} />
          </View>
        )}
      </View>

      <View style={s.panel}>
        <View style={s.statRow}>
          {stats.map((st) => (
            <StatTile key={st.label} small label={st.label} value={st.value} color={st.color} bg={st.bg} icon={st.icon} />
          ))}
        </View>
        {exercise.kind === 'reps' && e.scores.length > 0 && (
          <View style={s.repStrip}>
            <Caption>Rep quality</Caption>
            <RepBars scores={e.scores} height={22} />
          </View>
        )}
        {flaggedFaults.length > 0 && (
          <View style={s.chips}>
            {flaggedFaults.map(([id, label]) => {
              const n = e.tally[id] ?? 0;
              const now = e.activeFaults.has(id);
              return (
                <View key={id} style={[s.chip, { borderColor: now ? C.bad : C.warn }, now && s.chipNow]}>
                  <View style={[s.chipDot, { backgroundColor: now ? C.bad : C.warn }]} />
                  <Text style={[s.chipText, now && { color: C.bad }]}>{n ? `${label} · ${n}` : label}</Text>
                </View>
              );
            })}
          </View>
        )}
        <View style={s.actions}>
          <Button
            style={{ flex: 1 }}
            icon={e.counting ? 'pause' : 'play'}
            label={e.counting ? 'Pause' : e.hasProgress ? 'Resume' : 'Start'}
            onPress={toggleStart}
            disabled={e.resting || countdown > 0}
          />
          {exercise.kind === 'monitor' && (
            <Button variant="outline" icon="target-account" sublabel="Calibrate" accessibilityLabel="Calibrate good posture" onPress={() => e.calibratePosture()} />
          )}
          <Button
            variant="outline"
            icon="camera-flip-outline"
            sublabel="Flip"
            accessibilityLabel="Flip camera"
            onPress={() => {
              lastFrameAt.current = null;
              setFacing((f) => (f === 'front' ? 'back' : 'front'));
            }}
          />
          <Button variant="outline" icon="restart" sublabel="Reset" accessibilityLabel="Reset" onPress={() => e.reset()} />
          <Button variant="outline" icon="flag-checkered" sublabel="Finish" accessibilityLabel="Finish and save" onPress={finish} />
        </View>
      </View>

      <ConfirmModal
        visible={dialog === 'empty'}
        icon="arm-flex-outline"
        title="Nothing to save yet"
        message="Complete a few reps or seconds first before saving your session."
        onClose={() => setDialog(null)}
        actions={[{ label: 'Keep going', variant: 'primary', onPress: () => setDialog(null) }]}
      />

      <ConfirmModal
        visible={dialog === 'leave'}
        icon="content-save-outline"
        title="Save this session?"
        message="Your reps and form score will be added to your workout history."
        onClose={() => setDialog(null)}
        actions={[
          { label: 'Keep training', variant: 'outline', onPress: () => setDialog(null) },
          {
            label: 'Discard',
            variant: 'danger',
            onPress: () => {
              setDialog(null);
              setClosing(true);
              nav.back();
            },
          },
          {
            label: 'Save',
            variant: 'primary',
            onPress: () => {
              setDialog(null);
              saveAndFinish();
            },
          },
        ]}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: C.bg },
  permTitle: { color: C.text, fontSize: 20, fontWeight: '900' },
  permText: { color: C.muted, textAlign: 'center', lineHeight: 21, marginBottom: 8 },
  stage: { flex: 1, overflow: 'hidden', backgroundColor: '#0F172A' },
  topBar: { position: 'absolute', top: 10, left: 12, right: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  backCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.scrim, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginTop: 4, ...SHADOW.sm },
  counterWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 6, backgroundColor: C.scrim, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 11, paddingVertical: 2, ...SHADOW.sm },
  big: { color: '#fff', fontSize: 48, lineHeight: 54, fontWeight: '900' },
  bigLabel: { color: 'rgba(255,255,255,0.82)', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  pill: { backgroundColor: C.scrim, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 10, paddingVertical: 7, marginTop: 2, alignItems: 'flex-end', gap: 2, ...SHADOW.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  pillText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  romWrap: { position: 'absolute', right: 14, top: 164, bottom: 26, alignItems: 'center', gap: 4 },
  rom: { flex: 1, width: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.28)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', justifyContent: 'flex-end', overflow: 'hidden' },
  romFill: { width: '100%', borderRadius: 6 },
  romLabel: { color: '#ffffffcc', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  mascotCorner: { position: 'absolute', right: 0, top: 64, flexDirection: 'row', alignItems: 'center', maxWidth: '88%' },
  bubbleWrap: { flexDirection: 'row', alignItems: 'center', marginRight: -4 },
  bubbleCard: { backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 13, paddingVertical: 9, maxWidth: 220, ...SHADOW.md },
  bubbleBad: { backgroundColor: '#FFE4E6' },
  bubbleText: { color: '#13222F', fontSize: 13, fontWeight: '700', lineHeight: 18 },
  bubbleTail: {
    width: 0,
    height: 0,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderLeftWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: 'rgba(255,255,255,0.97)',
  },
  peekPress: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(15,23,42,0.68)', alignItems: 'center', justifyContent: 'center' },
  countdown: { color: '#5EEAD4', fontSize: 124, fontWeight: '900' },
  panel: { backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.line, padding: 12, gap: 9, ...SHADOW.md },
  statRow: { flexDirection: 'row', gap: 6 },
  repStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.panel2, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.warnSoft, borderRadius: 8, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 5 },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipNow: { backgroundColor: C.badSoft },
  chipText: { color: C.text, fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 6 },
});
