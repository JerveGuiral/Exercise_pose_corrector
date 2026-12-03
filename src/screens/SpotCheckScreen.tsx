import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission } from 'react-native-vision-camera';

import { LiveSkeletonView, usePointStore } from '../camera/LivePoints';
import { PoseCamera, type PoseFrame } from '../camera/PoseCamera';
import { SetupGhost } from '../camera/SetupGhost';
import { Mascot } from '../components/Mascot';
import { Text } from '../components/Text';
import { Button, ProgressRing } from '../components/ui';
import { WorkoutEngine } from '../core/engine';
import { posture } from '../core/exercises';
import { decodeMoveNet } from '../core/landmarks';
import { SetupDebouncer, setupCheck } from '../core/setup';
import { useNav } from '../navigation';
import { Coach } from '../services/coach';
import { refreshStreakSaver } from '../services/reminders';
import { addSession, loadPostureBaseline, savePostureBaseline } from '../services/storage';
import { C, R, S, SHADOW, T, scoreColor, tabular, themed } from '../theme';

/** How long the check watches you, and how long to hold still while calibrating. */
const CHECK_MS = 10000;
const CALIBRATE_MS = 3000;
/** In position this long before the check starts. */
const SETTLE_MS = 1000;

type Phase = 'setup' | 'calibrate' | 'check' | 'result';

/**
 * A 10-second posture spot-check, opened from a posture nudge (or Today). Much lighter than
 * leaving the camera on for hours: look at the phone, get a quick verdict, get back to work.
 */
export function SpotCheckScreen() {
  useKeepAwake();
  const nav = useNav();
  const { settings, profile } = nav;
  const { hasPermission, requestPermission } = useCameraPermission();
  const talk = settings.voice && settings.coachTalk !== 'quiet';
  const coach = useMemo(() => new Coach(talk, settings.haptics), [talk, settings.haptics]);
  useEffect(() => () => coach.stop(), [coach]);

  const engine = useMemo(() => new WorkoutEngine(posture, { ...settings, voice: false }), [settings]);
  const points = usePointStore();
  const [phase, setPhase] = useState<Phase>('setup');
  const [hint, setHint] = useState('Look at your phone so I can see your head and shoulders');
  const [progress, setProgress] = useState(0);
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ w: 0, h: 0 });
  const [result, setResult] = useState<{ good: number; slouched: boolean } | null>(null);

  const deb = useRef(new SetupDebouncer()).current;
  const phaseMs = useRef(0);
  const shown = useRef(0);
  const lastAt = useRef<number | null>(null);
  const step = useRef<(dt: number, w: number, h: number) => void>(() => {});

  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, [hasPermission, requestPermission]);

  useEffect(() => {
    engine.onCalibrated = (r) => {
      savePostureBaseline(r).catch(() => {});
    };
    loadPostureBaseline()
      .then((r) => {
        if (r !== undefined) engine.ctx.postureBaseline = r;
      })
      .catch(() => {});
  }, [engine]);

  const go = useCallback(
    (next: Phase) => {
      phaseMs.current = 0;
      shown.current = 0;
      setProgress(0);
      setPhase(next);
      if (next === 'calibrate') coach.say('Sit up tall and hold still.', true);
      if (next === 'check') {
        engine.start();
        coach.say('Checking. Sit as you normally do.', true);
      }
    },
    [coach, engine],
  );

  const finish = useCallback(async () => {
    engine.pause();
    const good = engine.goodPercent ?? 0;
    const slouched = engine.tally.slouch > 0 || engine.tally.head > 0;
    setResult({ good, slouched });
    setPhase('result');
    coach.signal(good >= 80 ? 'workoutDone' : 'faulty');
    coach.say(good >= 80 ? 'Great posture! Keep it up.' : 'You were slouching a bit. Sit tall and roll your shoulders back.', true);
    try {
      const { after } = await addSession(engine.toRecord());
      refreshStreakSaver(nav.reminders, after).catch(() => {});
    } catch {
      // saving is best-effort; the result is still shown
    }
  }, [engine, coach, nav.reminders]);

  // Moves through the phases from the camera frames (reassigned each render: always current state).
  step.current = (dt, w, h) => {
    if (phase === 'result') return;
    const fr = deb.update(setupCheck(engine.points, w, h, posture), dt);
    if (fr.hint !== hint && phase === 'setup') setHint(fr.hint);
    const inPlace = fr.ok && engine.positioned;
    const setBar = (x: number) => {
      const pr = Math.round(Math.min(1, x) * 20) / 20;
      if (pr !== shown.current) {
        shown.current = pr;
        setProgress(pr);
      }
    };

    if (phase === 'setup') {
      phaseMs.current = inPlace ? phaseMs.current + dt : 0;
      if (phaseMs.current >= SETTLE_MS) {
        // A saved calibration is reused; without one, a front view is calibrated first (side views don't need it).
        go(engine.ctx.postureBaseline === undefined && engine.ctx.lastFrontRatio !== undefined ? 'calibrate' : 'check');
      }
      return;
    }
    if (phase === 'calibrate') {
      phaseMs.current = inPlace ? phaseMs.current + dt : 0;
      setBar(phaseMs.current / CALIBRATE_MS);
      if (phaseMs.current >= CALIBRATE_MS) {
        engine.calibratePosture();
        go('check');
      }
      return;
    }
    const tracked = engine.goodMs + engine.badMs;
    setBar(tracked / CHECK_MS);
    if (tracked >= CHECK_MS) finish();
  };

  const onPose = useCallback(
    (f: PoseFrame) => {
      const now = Date.now();
      const dt = lastAt.current == null ? 33 : now - lastAt.current;
      lastAt.current = now;
      setFrame((cur) => (cur.w === f.frameWidth && cur.h === f.frameHeight ? cur : { w: f.frameWidth, h: f.frameHeight }));
      engine.process(decodeMoveNet(f.keypoints, f.frameWidth, f.frameHeight), dt);
      points.set(engine.points);
      step.current(dt, f.frameWidth, f.frameHeight);
    },
    [engine, points],
  );

  const again = (recalibrate: boolean) => {
    engine.reset();
    if (recalibrate) engine.ctx.postureBaseline = undefined;
    deb.reset();
    setResult(null);
    go('setup');
  };

  if (!hasPermission) {
    return (
      <SafeAreaView style={[s.screen, s.center]}>
        <Mascot size={76} mood="coaching" theme={profile.avatar} />
        <Text style={T.title}>Camera access needed</Text>
        <Text style={s.muted}>The check uses your camera to find your head and shoulders. No photo or video is saved.</Text>
        <Button label="Allow camera" onPress={() => Linking.openSettings()} />
        <Button label="Go back" variant="outline" onPress={nav.back} />
      </SafeAreaView>
    );
  }

  if (phase === 'result' && result) {
    const great = result.good >= 80;
    return (
      <SafeAreaView style={[s.screen, s.center]} edges={['top', 'bottom', 'left', 'right']}>
        <Mascot size={96} mood={great ? 'cheer' : 'coaching'} theme={profile.avatar} />
        <ProgressRing progress={result.good / 100} size={120} stroke={10} color={scoreColor(result.good)} accessibilityLabel={`${result.good} percent good posture`}>
          <Text style={[s.big, tabular, { color: scoreColor(result.good) }]}>{result.good}%</Text>
        </ProgressRing>
        <Text style={[T.title, { textAlign: 'center' }]}>{great ? 'Great posture!' : result.good >= 50 ? 'A little slouchy' : 'You were slouching'}</Text>
        <Text style={s.muted}>
          {great
            ? 'You sat tall for most of the check. Nice work.'
            : 'Sit back in your chair, ears over shoulders, and roll your shoulders back. A 1-minute neck reset helps.'}
        </Text>
        <View style={s.actions}>
          {!great && <Button label="1-minute neck reset" icon="play" onPress={() => nav.replace({ name: 'workout', exerciseId: 'chintuck' })} />}
          <Button label="Keep watching me (desk mode)" icon="monitor-dashboard" variant={great ? 'primary' : 'outline'} onPress={() => nav.replace({ name: 'workout', exerciseId: 'posture', desk: true })} />
          <Button label="Done" icon="check" variant="outline" onPress={nav.back} />
        </View>
        <Pressable onPress={() => again(true)} hitSlop={10} accessibilityRole="button">
          <Text style={s.link}>Not right? Recalibrate my good posture</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const title = phase === 'setup' ? 'Posture check · 10 s' : phase === 'calibrate' ? 'Sit up tall…' : 'Checking…';
  const sub =
    phase === 'setup'
      ? hint
      : phase === 'calibrate'
        ? 'Ears over shoulders, chest open. Saving this as your good posture.'
        : 'Sit as you normally do. Just a few seconds.';
  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={s.stage} onLayout={(e) => setView({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <PoseCamera facing="front" isActive={phase !== 'result'} onPose={onPose} />
        {phase === 'setup' && <SetupGhost width={view.w} height={view.h} view="upper" facing="front" ok={false} />}
        <LiveSkeletonView store={points} frameWidth={frame.w} frameHeight={frame.h} viewWidth={view.w} viewHeight={view.h} mirrored showNeck />
        <Pressable onPress={nav.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={s.back}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.onDark} />
        </Pressable>
      </View>
      <View style={s.panel} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${title}. ${sub}`}>
        <Mascot size={54} mood={phase === 'check' ? 'happy' : 'coaching'} theme={profile.avatar} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.panelTitle}>{title}</Text>
          <Text style={s.panelSub} numberOfLines={2}>
            {sub}
          </Text>
          <View style={s.bar}>
            <View style={[s.fill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    center: { alignItems: 'center', justifyContent: 'center', gap: S.md, padding: S.xl },
    muted: { color: C.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
    big: { fontSize: 30, fontWeight: '900' },
    actions: { alignSelf: 'stretch', gap: S.sm, marginTop: S.sm },
    link: { color: C.link, fontSize: 14, fontWeight: '800', marginTop: S.sm },
    stage: { flex: 1, backgroundColor: '#000000', overflow: 'hidden' },
    back: { position: 'absolute', top: 10, left: 12, width: 42, height: 42, borderRadius: 21, backgroundColor: C.scrim, alignItems: 'center', justifyContent: 'center' },
    panel: { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.lg, backgroundColor: C.panel, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, ...SHADOW.md },
    panelTitle: { color: C.text, fontSize: 18, fontWeight: '900' },
    panelSub: { color: C.muted, fontSize: 14, lineHeight: 19 },
    bar: { height: 8, borderRadius: 4, backgroundColor: C.panel2, overflow: 'hidden', marginTop: 4 },
    fill: { height: '100%', backgroundColor: C.accent, borderRadius: 4 },
  }),
);
