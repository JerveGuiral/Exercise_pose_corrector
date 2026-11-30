import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, AppState, Linking, Pressable, StyleSheet, View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission } from 'react-native-vision-camera';

import { type Facing, PoseCamera, type PoseFrame } from '../camera/PoseCamera';
import { SkeletonOverlay } from '../camera/SkeletonOverlay';
import { Mascot, PeekingMascot } from '../components/Mascot';
import { Button, Caption, ConfirmModal, RepBars, Sheet, StatTile, useToast } from '../components/ui';
import { type Tone, WorkoutEngine } from '../core/engine';
import { exerciseById } from '../core/exercises';
import { type Framing, checkFraming } from '../core/framing';
import { HANDS_UP_PAUSE_MS, HandsUpDetector, StillnessDetector } from '../core/gestures';
import { newlyEarned } from '../core/habits';
import { decodeMoveNet } from '../core/landmarks';
import { formatDuration, resolveSettings } from '../core/models';
import { applyScore, completeSession } from '../core/plans';
import { stepSettings } from '../core/routines';
import { type RoutineRun, useNav } from '../navigation';
import { Coach } from '../services/coach';
import { uploadSession } from '../services/cloud';
import { updatePip } from '../services/pip';
import { refreshStreakSaver } from '../services/reminders';
import { addSession, loadPlan, savePlan, saveReplay } from '../services/storage';
import { C, R, SHADOW, scoreColor, tabular } from '../theme';
import { AnimatedText, Text } from '../components/Text';

/** `sticky` bubbles (setup tips before Start) stay until the tip changes instead of auto-hiding. */
type Bubble = { text: string; tone: Tone; sticky?: boolean };

function friendlyBanner(raw: string): string {
  if (raw.startsWith('No one detected')) return 'Step into frame so I can see you!';
  if (raw === 'Ready. Tap Start') return 'Looking good! Tap Start when ready.';
  return raw;
}

export function WorkoutScreen({ exerciseId, run }: { exerciseId: string; run?: RoutineRun }) {
  useKeepAwake();
  const nav = useNav();
  const { profile } = nav;
  const exercise = exerciseById(exerciseId);
  const step = run?.routine.steps[run.index];
  const settings = useMemo(() => {
    const base = resolveSettings(nav.settings, exercise.id);
    return step ? stepSettings(base, step) : base;
  }, [nav.settings, exercise.id, step]);

  const coach = useMemo(() => new Coach(settings.voice, settings.haptics), [settings.voice, settings.haptics]);
  const engine = useMemo(() => new WorkoutEngine(exercise, settings), [exercise, settings]);
  useEffect(() => {
    engine.onSpeak = (m, force) => coach.say(m, force);
    engine.onSignal = coach.signal;
    return () => coach.stop();
  }, [engine, coach]);

  // The screen refreshes ~8×/s; the skeleton (LiveSkeleton) refreshes every camera frame.
  const ui = useSyncExternalStore(engine.subscribe, engine.getUiVersion);
  const e = engine;

  // Camera state
  const { hasPermission, requestPermission } = useCameraPermission();
  const [asked, setAsked] = useState(false);
  const [facing, setFacing] = useState<Facing>('front');
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [closing, setClosing] = useState(false);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const frameSize = useRef(frame);
  const [countdown, setCountdown] = useState(0);
  /** When the 3-2-1 ends (ms timestamp), or null when no countdown is running. */
  const [countdownEnd, setCountdownEnd] = useState<number | null>(null);
  const [dialog, setDialog] = useState<'empty' | 'leave' | 'reset' | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const toast = useToast();

  // Hands-free control and the live framing check.
  const hands = useRef(new HandsUpDetector()).current;
  const still = useRef(new StillnessDetector()).current;
  const starting = useRef(false);
  const [framing, setFraming] = useState<Framing>({ ok: false, hint: 'Step in front of the camera' });
  const framingHint = useRef(framing.hint);
  const afterFrame = useRef<(dt: number, fw: number, fh: number) => void>(() => {});
  const lastFrameAt = useRef<number | null>(null);

  // Pip's chat bubble. Before Start, Pip gives the setup tip (step back, move left, hold still…);
  // the bottom pill only says how to start. While training, Pip coaches form (anti-spam rules below).
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const hasBubble = useRef(true);
  hasBubble.current = bubble != null;
  const bubbleText = useRef<string | null>(null);
  bubbleText.current = bubble?.text ?? null;
  /** A setup tip the user tapped away; it stays hidden until Pip has a different tip. */
  const dismissedTip = useRef<string | null>(null);
  const bubbleMeta = useRef<{ text: string; tone: Tone; shownAt: number; hiddenAt: Record<string, number> }>({
    text: 'Step into frame so I can see you!',
    tone: 'info',
    shownAt: Date.now(),
    hiddenAt: {},
  });
  const bubbleAnim = useRef(new Animated.Value(1)).current;
  const countdownAnim = useRef(new Animated.Value(1)).current;
  const countAnim = useRef(new Animated.Value(1)).current;

  // Only set state when something actually changes. This used to run on every camera frame and
  // call setBubble(null) each time during the countdown/rest, which caused a render loop.
  useEffect(() => {
    if (e.resting || countdown > 0) {
      if (hasBubble.current) setBubble(null);
      return;
    }
    if (!e.counting) {
      // Setup tips before Start (or while paused).
      const text = e.hasProgress
        ? "Paused. Raise both hands or tap Resume when you're ready!"
        : framing.ok
          ? settings.autoStart
            ? "Perfect! Hold still and I'll start 🙌"
            : 'Looking great! Tap Start when ready.'
          : framing.hint;
      if (dismissedTip.current === text) return;
      dismissedTip.current = null;
      if (bubbleText.current !== text) setBubble({ text, tone: framing.ok ? 'good' : 'info', sticky: true });
      bubbleMeta.current.text = text;
      bubbleMeta.current.shownAt = Date.now();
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
  }, [e.banner, e.tone, e.resting, e.counting, e.hasProgress, countdown, ui, framing.ok, framing.hint, settings.autoStart]);

  // Auto-hide calm info/good bubbles after a few seconds so Pip doesn't spam
  useEffect(() => {
    if (!bubble) return;
    if (bubble.tone === 'bad' || bubble.sticky) return;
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
      if (bubble.sticky) dismissedTip.current = bubble.text;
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
      if (!active) {
        // Leaving the app mid-countdown cancels it instead of starting unseen.
        setCountdownEnd(null);
        setCountdown(0);
        starting.current = false;
        if (engine.counting) engine.pause();
      }
    });
    return () => sub.remove();
  }, [engine]);

  const onPose = useCallback(
    (f: PoseFrame) => {
      if (closing) return;
      const now = Date.now();
      const dt = lastFrameAt.current == null ? 33 : now - lastFrameAt.current;
      lastFrameAt.current = now;
      if (f.frameWidth !== frameSize.current.w || f.frameHeight !== frameSize.current.h) {
        frameSize.current = { w: f.frameWidth, h: f.frameHeight };
        setFrame(frameSize.current);
      }
      engine.process(decodeMoveNet(f.keypoints, f.frameWidth, f.frameHeight), dt);
      afterFrame.current(dt, f.frameWidth, f.frameHeight);
    },
    [engine, closing],
  );

  // ---------------------------------------------------------------- session

  const saveAndFinish = useCallback(async () => {
    if (closing) return;
    setClosing(true);
    engine.pause();
    const record = engine.toRecord();
    const { before, after } = await addSession(record);
    updatePip(after);
    refreshStreakSaver(nav.reminders, after).catch(() => {});
    uploadSession(record).catch(() => {});
    saveReplay(record.id, { best: engine.bestClip, worst: engine.worstClip, mirrored: facing === 'front' }).catch(() => {});
    const earned = [...(run?.earned ?? []), ...newlyEarned(before, record).map((b) => b.id)];
    const levelUps = [...(run?.levelUps ?? [])];

    const isLast = !run || run.index >= run.routine.steps.length - 1;
    if (run?.plan) {
      const plan = await loadPlan();
      if (plan) {
        const r = applyScore(plan, exercise.id, record.score);
        if (r.change === 'up') levelUps.push(exercise.id);
        await savePlan(isLast ? completeSession(r.state) : r.state);
      }
    }

    if (run && !isLast) {
      const next = run.routine.steps[run.index + 1];
      nav.replace({ name: 'workout', exerciseId: next.exerciseId, run: { ...run, index: run.index + 1, earned, levelUps } });
      return;
    }
    nav.replace({ name: 'summary', record, newBadges: earned, run, levelUps });
  }, [closing, engine, nav, run, exercise.id, facing]);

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
  }, [e.finished, closing, saveAndFinish, ui]);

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

  // Always act on the latest engine/coach, even if they were re-created during a countdown.
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const coachRef = useRef(coach);
  coachRef.current = coach;

  /**
   * 3-2-1 countdown driven by a deadline, not chained sleeps: it can't stall or start a stale
   * engine. Each tick reads the clock, so a busy frame only delays a digit, never stops it.
   */
  useEffect(() => {
    if (countdownEnd == null) return;
    let lastShown = -1;
    let id: ReturnType<typeof setInterval> | null = null;
    const tick = () => {
      const left = Math.ceil((countdownEnd - Date.now()) / 1000);
      if (left <= 0) {
        if (id) clearInterval(id);
        setCountdown(0);
        setCountdownEnd(null);
        starting.current = false;
        coachRef.current.say('Go', true);
        engineRef.current.start();
        return;
      }
      if (left !== lastShown) {
        lastShown = left;
        setCountdown(left);
        coachRef.current.say(String(left), true);
      }
    };
    id = setInterval(tick, 100);
    tick();
    return () => {
      if (id) clearInterval(id);
    };
  }, [countdownEnd]);

  const cancelCountdown = useCallback(() => {
    setCountdownEnd(null);
    setCountdown(0);
    starting.current = false;
  }, []);

  const toggleStart = useCallback(() => {
    const en = engineRef.current;
    if (en.counting) {
      en.pause();
      return;
    }
    if (starting.current) return;
    if (!en.hasProgress) {
      starting.current = true;
      setCountdownEnd(Date.now() + 3000);
      return;
    }
    en.start();
  }, []);

  // Runs after every camera frame: framing hints, hands-up gesture, auto-start.
  afterFrame.current = (dt, fw, fh) => {
    if (closing || e.resting || countdown > 0) return;
    const fr = checkFraming(engine.points, fw, fh, exercise.view ?? 'full');
    if (fr.hint !== framingHint.current) {
      framingHint.current = fr.hint;
      setFraming(fr);
      if (!engine.counting && !engine.hasProgress) coach.say(fr.hint);
    }

    // Hands-up toggles start/pause, except mid-set on exercises where the arms go overhead.
    const gestureAllowed = settings.gestures && !(engine.counting && exercise.armsOverhead);
    if (gestureAllowed && hands.update(engine.points, dt, engine.counting ? HANDS_UP_PAUSE_MS : undefined)) {
      if (engine.counting) {
        engine.pause();
        coach.say('Paused. Raise both hands to carry on.', true);
        toast.show('Paused. Raise both hands to resume', 'pause-circle-outline');
      } else {
        still.reset();
        toggleStart();
      }
      return;
    }
    if (!gestureAllowed) hands.reset();

    if (settings.autoStart && !engine.counting && !engine.hasProgress && !starting.current) {
      if (still.update(engine.points, engine.positioned && fr.ok, dt)) toggleStart();
    }
  };

  const calibrate = useCallback(() => {
    if (!engine.points) {
      toast.show('Sit in view of the camera first', 'alert-circle-outline');
      coach.say('I need to see you first.', true);
      return;
    }
    engine.calibratePosture();
    toast.show('Saved as your good posture', 'check-circle');
    coach.say('Calibrated. That is your good posture.', true);
  }, [engine, coach, toast]);

  /** Clears the session and re-arms hands-free start. */
  const restart = useCallback(() => {
    cancelCountdown();
    engine.reset();
    still.reset();
    hands.reset();
  }, [engine, still, hands, cancelCountdown]);

  const flipCamera = useCallback(() => {
    lastFrameAt.current = null;
    setFacing((f) => (f === 'front' ? 'back' : 'front'));
  }, []);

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
            // "% good" lives in the small pill on the camera, so it isn't repeated here.
            {
              label: 'Alerts',
              value: String(e.breaks),
              icon: 'bell-outline',
              color: e.breaks > 0 ? C.warn : C.muted,
              bg: e.breaks > 0 ? C.warnSoft : C.panel2,
            },
            { label: 'Time', value: formatDuration(e.goodMs + e.badMs), icon: 'timer-outline', color: C.text, bg: C.panel2 },
            {
              label: 'Calibrated',
              value: e.ctx.postureBaseline === undefined ? 'No' : 'Yes',
              icon: 'target-account',
              color: e.ctx.postureBaseline === undefined ? C.muted : C.good,
              bg: e.ctx.postureBaseline === undefined ? C.panel2 : C.goodSoft,
            },
          ];

  const poseDetected = e.points != null;
  const mascotMood = e.tone === 'good' ? 'proud' : e.tone === 'bad' ? 'coaching' : 'happy';
  const bubbleBorder = bubble?.tone === 'bad' ? C.bad : bubble?.tone === 'good' ? C.good : C.accent;
  // Only faults from this session (counted, or happening right now while counting), not pre-start flicker.
  const sessionFaults = Object.entries(exercise.faults).filter(([id]) => (e.tally[id] ?? 0) > 0 || (e.counting && e.activeFaults.has(id)));

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={s.stage} onLayout={(ev) => setView({ w: ev.nativeEvent.layout.width, h: ev.nativeEvent.layout.height })}>
        <PoseCamera facing={facing} isActive={appActive && !closing} onPose={onPose} />
        <LiveSkeleton
          engine={engine}
          frameWidth={frame.w}
          frameHeight={frame.h}
          viewWidth={view.w}
          viewHeight={view.h}
          mirrored={facing === 'front'}
          showAngles={settings.showAngles}
          showNeck={exercise.kind === 'monitor'}
        />

        {/* Top: back + pose status, then a big counter readable from 2 m */}
        <View style={s.topBar} pointerEvents="box-none">
          <Pressable
            onPress={leave}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [s.backCircle, pressed && { opacity: 0.75 }]}
          >
            <MaterialCommunityIcons name="arrow-left" size={22} color={C.onDark} />
          </Pressable>
          {exercise.kind === 'monitor' && (
            <View
              style={[s.goodPill, e.goodPercent != null && { borderColor: e.goodPercent >= 85 ? C.live : e.goodPercent >= 70 ? C.liveWarn : C.bad }]}
              accessible
              accessibilityRole="text"
              accessibilityLiveRegion="polite"
              accessibilityLabel={e.goodPercent == null ? 'Good posture: not measured yet' : `Good posture ${e.goodPercent} percent`}
            >
              <MaterialCommunityIcons name="human-handsup" size={15} color={C.onDarkMuted} />
              <Text style={[s.goodValue, tabular]}>{e.goodPercent == null ? '--%' : `${e.goodPercent}%`}</Text>
              <Text style={s.goodLabel}>good</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <View style={s.pill}>
            <View style={s.statusRow}>
              <View style={[s.statusDot, { backgroundColor: poseDetected ? C.live : C.liveWarn }]} />
              <Text style={s.statusText}>{poseDetected ? (e.counting ? 'LIVE' : 'READY') : 'FINDING'}</Text>
            </View>
            {exercise.kind !== 'monitor' && (
              <Text style={s.pillText}>
                SET <Text style={{ color: C.liveAccentSoft, fontWeight: '900' }}>{e.currentSet}</Text>/{settings.sets} · {e.setProgress}
              </Text>
            )}
            {exercise.kind === 'monitor' && <Text style={s.pillText}>{e.setProgress}</Text>}
            {run && (
              <Text style={s.pillText} numberOfLines={1}>
                {exercise.shortName} · {run.index + 1}/{run.routine.steps.length}
              </Text>
            )}
          </View>
        </View>

        {exercise.kind !== 'monitor' && (
          <View style={s.counterRow} pointerEvents="none">
            <View
              style={s.counterWrap}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${e.bigNumber} ${e.bigLabel}`}
              accessibilityLiveRegion="polite"
            >
              <AnimatedText style={[s.big, tabular, { transform: [{ scale: countAnim }] }]}>{e.bigNumber}</AnimatedText>
              <Text style={s.bigLabel}>{e.bigLabel.toUpperCase()}</Text>
            </View>
          </View>
        )}

        {exercise.kind === 'reps' && (
          <View style={s.romWrap} pointerEvents="none">
            <View style={s.rom} accessibilityLabel="Range of motion">
              <View style={[s.romFill, { height: `${Math.round(e.rom * 100)}%`, backgroundColor: e.romHit ? C.live : C.liveAccent }]} />
            </View>
            <Text style={s.romLabel}>DEPTH</Text>
          </View>
        )}

        {/* Upper-right edge Peeking Mascot + anti-spam chat bubble */}
        {!e.resting && countdown === 0 && (
          <View style={[s.mascotCorner, exercise.kind === 'monitor' && { top: 96 }]} pointerEvents="box-none">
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
                  <Text style={[s.bubbleText, bubble.tone === 'bad' && { color: C.badInk }]}>{bubble.text}</Text>
                </View>
                <View style={[s.bubbleTail, bubble.tone === 'bad' && { borderLeftColor: C.badSoft }]} />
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

        {!e.counting && !e.resting && countdown === 0 && (
          <View style={s.framingWrap} pointerEvents="none">
            <View
              style={[s.framingPill, { borderColor: framing.ok ? C.live : C.liveWarn }]}
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={framing.hint}
            >
              <MaterialCommunityIcons
                name={hands.progress > 0 ? 'human-handsup' : framing.ok ? 'check-circle' : 'alert-circle-outline'}
                size={20}
                color={hands.progress > 0 || framing.ok ? C.live : C.liveWarn}
              />
              <View style={{ flexShrink: 1 }}>
                <Text style={s.framingText}>
                  {hands.progress > 0
                    ? 'Keep your hands up…'
                    : e.hasProgress
                      ? 'Paused'
                      : framing.ok && settings.autoStart
                        ? 'Hold still to start…'
                        : framing.ok
                          ? 'Ready when you are'
                          : 'Getting you in frame…'}
                </Text>
                {settings.gestures && hands.progress === 0 && (
                  <Text style={s.framingSub}>{e.hasProgress ? 'Raise both hands to resume' : 'Or raise both hands to start'}</Text>
                )}
              </View>
            </View>
            {/* Always laid out (faded when idle) so the pill above never jumps. */}
            <View style={[s.holdBar, { opacity: hands.progress > 0 || (framing.ok && settings.autoStart && !e.hasProgress && still.progress > 0) ? 1 : 0 }]}>
              <View style={[s.holdFill, { width: `${Math.round((hands.progress > 0 ? hands.progress : still.progress) * 100)}%` }]} />
            </View>
          </View>
        )}

        {countdown > 0 && (
          <View style={s.overlay}>
            <Caption color={C.onDark}>Get ready</Caption>
            <AnimatedText style={[s.countdown, { transform: [{ scale: countdownAnim }] }]}>{countdown}</AnimatedText>
          </View>
        )}

        {e.resting && (
          <View style={s.overlay}>
            <Caption color={C.onDark}>Rest</Caption>
            <Text style={[s.countdown, tabular]}>{e.restSecondsLeft}</Text>
            <Text style={{ color: C.onDark, marginBottom: 16, fontSize: 15 }}>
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
        {/* One fixed-height feedback slot: its content changes, its size never does, so the camera
            above never jumps. (Showing/hiding tips and chips here used to make the screen shake.) */}
        <View style={s.slot}>
          {exercise.kind === 'monitor' && e.ctx.postureBaseline === undefined ? (
            <Pressable onPress={calibrate} accessibilityRole="button" accessibilityLabel="Calibrate good posture" style={({ pressed }) => [s.calibrateHint, pressed && { opacity: 0.8 }]}>
              <MaterialCommunityIcons name="target-account" size={20} color={C.accent} />
              <Text style={s.calibrateText} numberOfLines={2}>
                Sit up tall, then tap here to save it as your good posture.
              </Text>
            </Pressable>
          ) : sessionFaults.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
              {sessionFaults.map(([id, label]) => {
                const n = e.tally[id] ?? 0;
                const now = e.counting && e.activeFaults.has(id);
                return (
                  <View key={id} style={[s.chip, { borderColor: now ? C.bad : C.warn }, now && s.chipNow]}>
                    <View style={[s.chipDot, { backgroundColor: now ? C.bad : C.warn }]} />
                    <Text style={[s.chipText, now && { color: C.bad }]}>{n ? `${label} · ${n}` : label}</Text>
                  </View>
                );
              })}
            </ScrollView>
          ) : exercise.kind === 'reps' && e.scores.length > 0 ? (
            <View style={s.repStrip}>
              <Caption icon="chart-bar">Rep quality</Caption>
              <RepBars scores={e.scores} height={22} />
            </View>
          ) : (
            <View style={s.slotEmpty}>
              <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color={C.muted} />
              <Text style={s.slotText} numberOfLines={1}>
                {exercise.kind === 'monitor' ? 'Posture alerts will show here' : exercise.kind === 'hold' ? 'Form tips will show here' : 'Your rep scores will show here'}
              </Text>
            </View>
          )}
        </View>
        <View style={s.actions}>
          <Button
            style={{ flex: 1 }}
            icon={e.counting ? 'pause' : 'play'}
            label={e.counting ? 'Pause' : e.hasProgress ? 'Resume' : 'Start'}
            onPress={toggleStart}
            disabled={e.resting || countdown > 0}
          />
          <Button variant="outline" icon="flag-checkered" sublabel="Finish" accessibilityLabel="Finish and save" onPress={finish} />
          <Button variant="outline" icon="dots-horizontal" sublabel="More" accessibilityLabel="More options" onPress={() => setMenuOpen(true)} />
        </View>
      </View>

      <toast.Toast bottom={200} />

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <View style={{ gap: 4 }}>
          {exercise.kind === 'monitor' && (
            <MenuItem
              icon="target-account"
              label="Calibrate good posture"
              hint={e.ctx.postureBaseline === undefined ? 'Sit tall first, then tap' : 'Calibrated. Tap to save again'}
              onPress={() => {
                setMenuOpen(false);
                calibrate();
              }}
            />
          )}
          <MenuItem
            icon="camera-flip-outline"
            label="Flip camera"
            hint={facing === 'front' ? 'Using front camera' : 'Using back camera'}
            onPress={() => {
              setMenuOpen(false);
              flipCamera();
            }}
          />
          <MenuItem
            icon="restart"
            label="Start over"
            hint="Clears reps and score for this session"
            danger
            onPress={() => {
              setMenuOpen(false);
              if (engine.hasProgress) setDialog('reset');
              else restart();
            }}
          />
        </View>
      </Sheet>

      <ConfirmModal
        visible={dialog === 'reset'}
        icon="restart"
        iconColor={C.bad}
        iconBg={C.badSoft}
        title="Start over?"
        message="Your reps and form score from this session will be cleared."
        onClose={() => setDialog(null)}
        actions={[
          { label: 'Cancel', variant: 'outline', onPress: () => setDialog(null) },
          {
            label: 'Start over',
            variant: 'danger',
            onPress: () => {
              setDialog(null);
              restart();
            },
          },
        ]}
      />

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

/** Redraws only the skeleton on every camera frame, so the rest of the screen stays light. */
function LiveSkeleton({
  engine,
  ...rest
}: { engine: WorkoutEngine } & Omit<React.ComponentProps<typeof SkeletonOverlay>, 'points' | 'highlighted' | 'labels'>) {
  useSyncExternalStore(engine.subscribe, engine.getVersion);
  return <SkeletonOverlay {...rest} points={engine.points} highlighted={engine.highlighted} labels={engine.labels} />;
}

function MenuItem({
  icon,
  label,
  hint,
  danger,
  onPress,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  hint: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} style={({ pressed }) => [s.menuItem, pressed && { backgroundColor: C.panel2 }]}>
      <View style={[s.menuIcon, danger && { backgroundColor: C.badSoft }]}>
        <MaterialCommunityIcons name={icon} size={22} color={danger ? C.bad : C.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.menuLabel, danger && { color: C.bad }]}>{label}</Text>
        <Text style={s.menuHint}>{hint}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: C.bg },
  permTitle: { color: C.text, fontSize: 20, fontWeight: '900' },
  permText: { color: C.muted, textAlign: 'center', lineHeight: 21, marginBottom: 8 },
  stage: { flex: 1, overflow: 'hidden', backgroundColor: C.ink },
  topBar: { position: 'absolute', top: 10, left: 12, right: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  backCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.scrim, borderWidth: 1, borderColor: C.glassLine, alignItems: 'center', justifyContent: 'center', marginTop: 4, ...SHADOW.sm },
  counterRow: { position: 'absolute', top: 64, left: 0, right: 0, alignItems: 'center' },
  goodPill: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, backgroundColor: C.scrim, borderRadius: R.pill, borderWidth: 1.5, borderColor: C.glassLine, paddingHorizontal: 12, paddingVertical: 7, ...SHADOW.sm },
  goodValue: { color: C.onDark, fontSize: 17, fontWeight: '900' },
  goodLabel: { color: C.onDarkMuted, fontSize: 12, fontWeight: '800' },
  counterWrap: { alignItems: 'center', backgroundColor: C.scrim, borderRadius: R.xl, borderWidth: 1, borderColor: C.glassLine, paddingHorizontal: 22, paddingTop: 2, paddingBottom: 8, minWidth: 140, ...SHADOW.md },
  big: { color: C.onDark, fontSize: 80, lineHeight: 88, fontWeight: '900' },
  bigLabel: { color: C.onDarkMuted, fontSize: 13, fontWeight: '800', letterSpacing: 1.4, marginTop: -4 },
  pill: { backgroundColor: C.scrim, borderRadius: 12, borderWidth: 1, borderColor: C.glassLine, paddingHorizontal: 10, paddingVertical: 7, marginTop: 2, alignItems: 'flex-end', gap: 2, ...SHADOW.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { color: C.onDark, fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  pillText: { color: C.onDark, fontSize: 12, fontWeight: '700' },
  romWrap: { position: 'absolute', left: 14, top: 200, bottom: 26, alignItems: 'center', gap: 4 },
  rom: { flex: 1, width: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.28)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', justifyContent: 'flex-end', overflow: 'hidden' },
  romFill: { width: '100%', borderRadius: 6 },
  romLabel: { color: C.onDarkMuted, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  mascotCorner: { position: 'absolute', right: 0, top: 200, flexDirection: 'row', alignItems: 'center', maxWidth: '88%' },
  bubbleWrap: { flexDirection: 'row', alignItems: 'center', marginRight: -4 },
  bubbleCard: { backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 13, paddingVertical: 9, maxWidth: 220, ...SHADOW.md },
  bubbleBad: { backgroundColor: C.badSoft },
  bubbleText: { color: C.text, fontSize: 13, fontWeight: '700', lineHeight: 18 },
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
  countdown: { color: C.liveAccentSoft, fontSize: 124, fontWeight: '900' },
  panel: { backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.line, padding: 12, gap: 9, ...SHADOW.md },
  statRow: { flexDirection: 'row', gap: 6 },
  repStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, height: '100%', backgroundColor: C.panel2, borderRadius: R.md, paddingHorizontal: 12 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.warnSoft, borderRadius: 8, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 5 },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipNow: { backgroundColor: C.badSoft },
  chipText: { color: C.text, fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
  slot: { height: 56, justifyContent: 'center' },
  slotEmpty: { flexDirection: 'row', alignItems: 'center', gap: 8, height: '100%', paddingHorizontal: 12, borderRadius: R.md, backgroundColor: C.panel2 },
  slotText: { color: C.muted, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  framingWrap: { position: 'absolute', left: 40, right: 40, bottom: 18, alignItems: 'center', gap: 6 },
  framingPill: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.scrim, borderRadius: R.lg, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '100%', ...SHADOW.md },
  framingText: { color: C.onDark, fontSize: 16, fontWeight: '800' },
  framingSub: { color: C.onDarkMuted, fontSize: 12, fontWeight: '600', marginTop: 1 },
  holdBar: { width: 160, height: 6, borderRadius: 3, backgroundColor: C.glassLine, overflow: 'hidden' },
  holdFill: { height: '100%', backgroundColor: C.live },
  calibrateHint: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accentSoft, borderRadius: R.md, borderWidth: 1, borderColor: C.accent, paddingHorizontal: 12, height: '100%' },
  calibrateText: { flex: 1, color: C.text, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: R.md, padding: 10, minHeight: 60 },
  menuIcon: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { color: C.text, fontSize: 16, fontWeight: '800' },
  menuHint: { color: C.muted, fontSize: 12, marginTop: 1 },
});
