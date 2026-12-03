import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission } from 'react-native-vision-camera';

import { type Facing, PoseCamera, type PoseFrame } from '../camera/PoseCamera';
import { SkeletonOverlay } from '../camera/SkeletonOverlay';
import { Mascot } from '../components/Mascot';
import { Button, Caption, Chip, ConfirmModal, Sheet, StatTile, useToast } from '../components/ui';
import { type Tone, WorkoutEngine } from '../core/engine';
import { exerciseById } from '../core/exercises';
import type { Framing } from '../core/framing';
import { MIN_QUALITY, SetupDebouncer, setupCheck } from '../core/setup';
import { TALK_HINT, TALK_LABEL, TALK_LEVELS } from '../core/talk';
import { SetupGhost } from '../camera/SetupGhost';
import { DemoCard } from '../components/DemoCard';
import { FeedbackSheet } from '../components/FeedbackSheet';
import type { VoiceCommand } from '../core/voice';
import { useVoiceCommands } from '../services/voice';
import { HANDS_UP_PAUSE_MS, HandsUpDetector, StillnessDetector } from '../core/gestures';
import { newlyEarned } from '../core/habits';
import { decodeMoveNet } from '../core/landmarks';
import { formatDuration, resolveSettings } from '../core/models';
import { applyScore, completeSession } from '../core/plans';
import { stepSettings } from '../core/routines';
import { type RoutineRun, useNav } from '../navigation';
import { Coach } from '../services/coach';
import { uploadSession } from '../services/cloud';
import { refreshStreakSaver } from '../services/reminders';
import { addSession, loadFlag, loadPlan, loadPostureBaseline, saveFlag, savePlan, savePostureBaseline, saveReplay } from '../services/storage';
import { C, R, SHADOW, scoreColor, tabular, themed } from '../theme';
import { AnimatedText, Text } from '../components/Text';

/** `sticky` bubbles (setup tips before Start) stay until the tip changes instead of auto-hiding. */
type Bubble = { text: string; tone: Tone; sticky?: boolean };

const PLACEMENT_TIPS: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; title: string; text: string }[] = [
  { icon: 'cellphone', title: 'Lean it on anything', text: 'A wall, chair, shoe or a stack of books. About knee to waist height works best.' },
  { icon: 'walk', title: 'Take 2–3 steps back', text: "You don't have to fill the screen. Pip zooms in on you automatically." },
  { icon: 'account-eye-outline', title: 'Face the phone', text: 'Most moves work facing the screen, so you can see yourself. A slight turn is even better.' },
  { icon: 'lightbulb-on-outline', title: 'Light in front of you', text: 'Avoid a bright window behind you. Pip needs to see your joints.' },
];

/** Desk mode: frames analysed per second, and how long a slouch lasts before a vibration. */
const DESK_FPS = 5;
const DESK_ALERT_AFTER_MS = 30000;
const DESK_ALERT_EVERY_MS = 60000;
const DESK_TIPS: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; text: string }[] = [
  { icon: 'brightness-4', text: 'The screen goes dark and Pip checks about 5 times a second: much less heat and battery.' },
  { icon: 'volume-off', text: 'Silent: no voice. Your phone vibrates only if you slouch for 30 seconds.' },
  { icon: 'cellphone-lock', text: 'Keep Pip Coach open on screen. Plug in the charger for long sessions.' },
];

function friendlyBanner(raw: string): string {
  if (raw.startsWith('No one detected')) return 'Step into frame so I can see you!';
  if (raw === 'Ready. Tap Start') return 'Looking good! Tap Start when ready.';
  return raw;
}

export function WorkoutScreen({ exerciseId, run, desk: openDesk }: { exerciseId: string; run?: RoutineRun; desk?: boolean }) {
  useKeepAwake();
  const nav = useNav();
  const { profile } = nav;
  const exercise = exerciseById(exerciseId);
  const step = run?.routine.steps[run.index];
  // Changing how much Pip talks mid-workout must not restart the session, so it's left out here
  // and applied to the running engine below.
  const settingsKey = JSON.stringify({ ...nav.settings, coachTalk: undefined });
  const settings = useMemo(() => {
    const base = resolveSettings(nav.settings, exercise.id);
    return step ? stepSettings(base, step) : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsKey, exercise.id, step]);
  const talkLevel = nav.settings.coachTalk ?? 'normal';

  const coach = useMemo(() => new Coach(settings.voice, settings.haptics), [settings.voice, settings.haptics]);
  const engine = useMemo(() => new WorkoutEngine(exercise, settings), [exercise, settings]);
  useEffect(() => {
    engine.onSpeak = (m, force) => coach.say(m, force);
    engine.onSignal = (sig) => {
      coach.signal(sig);
      flashRef.current(sig);
    };
    return () => coach.stop();
  }, [engine, coach]);
  useEffect(() => {
    engine.talk.level = talkLevel;
  }, [engine, talkLevel]);

  // Posture: remember the good-posture calibration between sessions.
  const [hasBaseline, setHasBaseline] = useState(false);
  useEffect(() => {
    if (exercise.kind !== 'monitor') return;
    engine.onCalibrated = (r) => {
      setHasBaseline(true);
      savePostureBaseline(r).catch(() => {});
    };
    loadPostureBaseline()
      .then((r) => {
        if (r !== undefined && engine.ctx.postureBaseline === undefined) {
          engine.ctx.postureBaseline = r;
          setHasBaseline(true);
        }
      })
      .catch(() => {});
  }, [engine, exercise.kind]);

  // Desk mode (posture only): dark screen, ~5 checks a second, no voice, a vibration only after
  // 30 s of slouching. For long study/work sessions without the heat, noise and battery drain.
  const [desk, setDesk] = useState(false);
  const [deskSheet, setDeskSheet] = useState(!!openDesk && exercise.kind === 'monitor');
  const [deskMinutes, setDeskMinutes] = useState(60);
  const deskRef = useRef(desk);
  deskRef.current = desk;
  useEffect(() => {
    if (!desk) return;
    const prev = { voice: coach.voice, haptics: coach.haptics, after: engine.alertAfterMs, every: engine.alertEveryMs, minutes: engine.monitorMinutes };
    coach.voice = false;
    coach.haptics = true;
    engine.alertAfterMs = DESK_ALERT_AFTER_MS;
    engine.alertEveryMs = DESK_ALERT_EVERY_MS;
    engine.monitorMinutes = Math.max(engine.monitorMinutes, deskMinutes);
    return () => {
      coach.voice = prev.voice;
      coach.haptics = prev.haptics;
      engine.alertAfterMs = prev.after;
      engine.alertEveryMs = prev.every;
    };
  }, [desk, deskMinutes, coach, engine]);

  // Eyes-free feedback: the screen edge flashes green for a clean rep and amber for a faulty one,
  // visible from the corner of your eye when you're turned away from the phone.
  const flashGood = useRef(new Animated.Value(0)).current;
  const flashBad = useRef(new Animated.Value(0)).current;
  const flashRef = useRef<(sig: string) => void>(() => {});
  flashRef.current = (sig) => {
    const v = sig === 'clean' ? flashGood : sig === 'faulty' || sig === 'partial' ? flashBad : null;
    if (!v) return;
    v.setValue(1);
    Animated.timing(v, { toValue: 0, duration: 700, useNativeDriver: true }).start();
  };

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
  const [demoOpen, setDemoOpen] = useState(false);
  /** Phone placement tips, shown once before the first camera workout (and from the ⋯ menu). */
  const [placeOpen, setPlaceOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  useEffect(() => {
    loadFlag('placement')
      .then((seen) => {
        if (!seen && !openDesk) setPlaceOpen(true);
      })
      .catch(() => {});
  }, []);
  const closePlacement = useCallback(() => {
    setPlaceOpen(false);
    saveFlag('placement').catch(() => {});
  }, []);
  const toast = useToast();

  // Hands-free control and the live framing check.
  const hands = useRef(new HandsUpDetector()).current;
  const still = useRef(new StillnessDetector()).current;
  const starting = useRef(false);
  const [framing, setFraming] = useState<Framing>({ ok: false, hint: 'Step in front of the camera' });
  const framingHint = useRef(framing.hint);
  const setupDeb = useRef(new SetupDebouncer()).current;
  const lastPip = useRef(0);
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
    // While training, the bubble only shows what Pip actually decided to say (see core/talk.ts),
    // not every phase cue, so it doesn't flicker or nag.
    const pip = e.pip;
    if (!pip || pip.seq === lastPip.current) {
      if (bubble?.sticky) setBubble(null);
      return;
    }
    lastPip.current = pip.seq;
    bubbleMeta.current.text = pip.text;
    bubbleMeta.current.shownAt = Date.now();
    setBubble({ text: pip.text, tone: pip.tone });
  }, [e.banner, e.tone, e.resting, e.counting, e.hasProgress, countdown, ui, framing.ok, framing.hint, settings.autoStart]);

  // Auto-hide calm info/good bubbles after a few seconds so Pip doesn't spam
  useEffect(() => {
    if (!bubble) return;
    if (bubble.sticky) return;
    const ttl = bubble.tone === 'good' ? 3200 : 5000;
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
      } else if (deskRef.current && engine.hasProgress && !engine.counting && !engine.finished) {
        // Desk mode carries on by itself when you come back to the app.
        engine.start();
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
        // Posture without a saved calibration: the user was asked to sit tall during the countdown.
        const en = engineRef.current;
        if (en.exercise.kind === 'monitor' && en.ctx.postureBaseline === undefined) en.calibratePosture();
        en.start();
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
    // Framing (only the joints this exercise tracks) + facing; most moves now work facing the phone.
    // Debounced so hints don't flip between "step back" and "come closer".
    const fr = setupDeb.update(setupCheck(engine.points, fw, fh, exercise), dt);
    if (fr.hint !== framingHint.current) {
      framingHint.current = fr.hint;
      setFraming(fr);
      if (!engine.counting && !engine.hasProgress) engine.say('setup', fr.hint);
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

    // No hands-free start while a sheet (tips, demo, menu) is covering the camera.
    if (settings.autoStart && !engine.counting && !engine.hasProgress && !starting.current && !placeOpen && !demoOpen && !menuOpen && !feedbackOpen && !deskSheet) {
      if (still.update(engine.points, engine.positioned && fr.ok, dt)) toggleStart();
    }
  };

  const calibrate = useCallback(() => {
    if (!engine.points) {
      toast.show('Sit in view of the camera first', 'alert-circle-outline');
      coach.say('I need to see you first.', true);
      return;
    }
    if (!engine.calibratePosture()) {
      toast.show('Face the camera to calibrate', 'alert-circle-outline');
      return;
    }
    toast.show('Saved as your good posture', 'check-circle');
    coach.say('Calibrated. That is your good posture.', true);
  }, [engine, coach, toast]);

  /** Clears the session and re-arms hands-free start. */
  // Voice commands (opt-in). The handler is reassigned each render so it always sees current state.
  const voiceCmd = useRef<(c: VoiceCommand) => void>(() => {});
  const voice = useVoiceCommands(!!settings.voiceCommands && appActive && !closing, (c) => voiceCmd.current(c), coach.isSpeaking);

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

  voiceCmd.current = (c) => {
    switch (c) {
      case 'start':
      case 'resume':
        if (!engine.counting && !engine.resting && countdown === 0) toggleStart();
        break;
      case 'pause':
        if (engine.counting) {
          engine.pause();
          coach.say('Paused. Say resume when you are ready.', true);
        }
        break;
      case 'finish':
        finish();
        break;
      case 'calibrate':
        if (exercise.kind === 'monitor') calibrate();
        break;
      case 'demo':
        if (!engine.counting) setDemoOpen(true);
        break;
      case 'status': {
        const line =
          exercise.kind === 'reps'
            ? `${engine.setReps} reps this set${engine.averageScore != null ? `, form ${engine.averageScore}` : ''}.`
            : exercise.kind === 'hold'
              ? `${Math.floor(engine.holdMs / 1000)} seconds${engine.goodPercent != null ? `, ${engine.goodPercent} percent good form` : ''}.`
              : engine.goodPercent != null
                ? `${engine.goodPercent} percent good posture so far.`
                : 'I am still watching your posture.';
        coach.say(line, true);
        break;
      }
    }
  };

  // ---------------------------------------------------------------- render

  if (!hasPermission) {
    return (
      <SafeAreaView style={[s.screen, s.center]}>
        <Mascot size={76} mood="coaching" theme={profile.avatar} />
        <Text style={s.permTitle}>Camera access needed</Text>
        <Text style={s.permText}>Pip Coach uses your camera to track body keypoints on-device. No video is saved.</Text>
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
            { label: 'Best', value: formatDuration(e.bestStreakMs), icon: 'trophy-outline', color: C.link, bg: C.accentSoft },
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
  // Compact counter pill (top bar) for every kind of exercise.
  const counter =
    exercise.kind === 'reps'
      ? { value: String(e.setReps), target: `/${settings.targetReps}`, label: 'reps', a11y: `${e.setReps} of ${settings.targetReps} reps` }
      : exercise.kind === 'hold'
        ? { value: `${Math.floor(e.holdMs / 1000)}s`, target: `/${settings.holdSeconds}s`, label: 'hold', a11y: `${Math.floor(e.holdMs / 1000)} of ${settings.holdSeconds} seconds` }
        : {
            value: e.goodPercent == null ? '--%' : `${e.goodPercent}%`,
            target: '',
            label: 'good',
            a11y: e.goodPercent == null ? 'Good posture not measured yet' : `Good posture ${e.goodPercent} percent`,
          };

  const deskStatus = !poseDetected
    ? { label: "Can't see you", color: '#8A8A8A' }
    : countdown > 0
      ? { label: 'Sit up tall…', color: '#8A8A8A' }
      : !e.counting
        ? { label: 'Paused', color: '#8A8A8A' }
        : e.activeFaults.size
          ? { label: 'Slouching', color: '#C98A2B' }
          : { label: 'Sitting tall', color: '#3E9C6E' };

  // What Pip says in the coach row (one place for every tip).
  const needsCalibration = exercise.kind === 'monitor' && e.ctx.postureBaseline === undefined && poseDetected && framing.ok;
  const holdProgress = hands.progress > 0 ? hands.progress : framing.ok && settings.autoStart && !e.hasProgress ? still.progress : 0;
  const encouragement = exercise.kind === 'reps' ? 'Nice rhythm, keep going! 💪' : exercise.kind === 'hold' ? 'Hold steady and breathe 🫁' : 'Sitting tall, nice! 🌟';
  const tip: { text: string; sub: string; tone: Tone; mood: 'happy' | 'proud' | 'coaching' | 'cheer'; progress: number; onPress?: () => void } =
    countdown > 0
      ? exercise.kind === 'monitor' && e.ctx.postureBaseline === undefined
        ? { text: "Sit up tall! I'm saving this as your good posture 🎯", sub: 'Ears over shoulders, chest open', tone: 'info', mood: 'cheer', progress: 0 }
        : { text: 'Here we go! Get into position 💪', sub: '', tone: 'info', mood: 'cheer', progress: 0 }
      : e.resting
        ? { text: 'Great set! Shake it out and breathe.', sub: `Next: set ${e.currentSet + 1} of ${settings.sets}`, tone: 'good', mood: 'proud', progress: 0 }
        : needsCalibration
          ? { text: "Sit up tall and press Start. I'll save it as your good posture 🎯", sub: 'Or tap here to save it now', tone: 'info', mood: 'coaching', progress: 0, onPress: calibrate }
          : !e.counting
            ? {
                text: bubble?.text ?? framing.hint,
                sub:
                  hands.progress > 0
                    ? 'Keep your hands up…'
                    : e.hasProgress
                      ? settings.gestures ? 'Raise both hands or tap Resume' : 'Tap Resume when ready'
                      : framing.ok && settings.autoStart
                        ? settings.gestures ? 'Hold still to start · or raise both hands' : 'Hold still to start'
                        : settings.gestures ? 'Tap Start · or raise both hands' : 'Tap Start when ready',
                tone: framing.ok ? 'good' : 'info',
                mood: framing.ok ? 'happy' : 'coaching',
                progress: holdProgress,
              }
            : bubble
              ? { text: bubble.text, sub: '', tone: bubble.tone, mood: bubble.tone === 'bad' ? 'coaching' : bubble.tone === 'good' ? 'proud' : 'happy', progress: 0 }
              : { text: e.quality < MIN_QUALITY ? friendlyBanner(e.banner) : encouragement, sub: e.quality < MIN_QUALITY ? '' : friendlyBanner(e.banner), tone: e.quality < MIN_QUALITY ? 'info' : 'good', mood: 'happy', progress: 0 };
  const coachTone = tip.tone === 'bad' ? s.coachBad : tip.tone === 'good' ? s.coachGood : s.coachInfo;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={s.stage} onLayout={(ev) => setView({ w: ev.nativeEvent.layout.width, h: ev.nativeEvent.layout.height })}>
        <PoseCamera facing={facing} isActive={appActive && !closing} onPose={onPose} maxFps={desk ? DESK_FPS : undefined} />
        {!e.counting && !e.resting && !e.hasProgress && countdown === 0 && (
          <SetupGhost width={view.w} height={view.h} view={exercise.view ?? 'full'} facing={exercise.facing ?? 'any'} ok={framing.ok} />
        )}
        <Animated.View pointerEvents="none" style={[s.flash, { borderColor: C.live, opacity: flashGood }]} />
        <Animated.View pointerEvents="none" style={[s.flash, { borderColor: C.liveWarn, opacity: flashBad }]} />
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

        {/* Top bar: back, a compact counter pill, and pose status. The camera stays clear for the user. */}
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
          <View
            style={[
              s.counterPill,
              exercise.kind === 'monitor' && e.goodPercent != null && { borderColor: e.goodPercent >= 85 ? C.live : e.goodPercent >= 70 ? C.liveWarn : C.bad },
            ]}
            accessible
            accessibilityRole="text"
            accessibilityLiveRegion="polite"
            accessibilityLabel={counter.a11y}
          >
            <AnimatedText style={[s.counterValue, tabular, { transform: [{ scale: countAnim }] }]}>{counter.value}</AnimatedText>
            {counter.target ? <Text style={[s.counterTarget, tabular]}>{counter.target}</Text> : null}
            <Text style={s.counterLabel}>{counter.label}</Text>
          </View>
          <View style={{ flex: 1 }} />
          <View style={s.pill}>
            <View style={s.statusRow}>
              <View style={[s.statusDot, { backgroundColor: poseDetected ? C.live : C.liveWarn }]} />
              <Text style={s.statusText}>{poseDetected ? (e.counting ? 'LIVE' : 'READY') : 'FINDING'}</Text>
              {voice.listening && <MaterialCommunityIcons name="microphone" size={14} color={C.live} accessibilityLabel="Listening for voice commands" />}
              {poseDetected && (
                <MaterialCommunityIcons
                  name={e.quality >= 0.75 ? 'eye-check-outline' : e.quality >= MIN_QUALITY ? 'eye-outline' : 'eye-off-outline'}
                  size={14}
                  color={e.quality >= 0.75 ? C.live : e.quality >= MIN_QUALITY ? C.liveWarn : C.bad}
                  accessibilityLabel={`Tracking ${e.quality >= 0.75 ? 'good' : e.quality >= MIN_QUALITY ? 'fair' : 'poor'}`}
                />
              )}
            </View>
            {exercise.kind !== 'monitor' && (
              <Text style={s.pillText}>
                SET <Text style={{ color: C.liveAccentSoft, fontWeight: '900' }}>{e.currentSet}</Text>/{settings.sets}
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

        {exercise.kind === 'reps' && (
          <View style={s.romWrap} pointerEvents="none">
            <View style={s.rom} accessibilityLabel="Range of motion">
              <View style={[s.romFill, { height: `${Math.round(e.rom * 100)}%`, backgroundColor: e.romHit ? C.live : C.liveAccent }]} />
            </View>
            <Text style={s.romLabel}>DEPTH</Text>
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
        {/* Coach row: Pip and his tip live in the panel, so nothing covers the user on camera.
            Fixed height: the text changes, the size never does (no screen jumps). */}
        <Pressable
          onPress={tip.onPress}
          disabled={!tip.onPress}
          accessibilityRole={tip.onPress ? 'button' : 'text'}
          accessibilityLabel={`Pip says: ${tip.text}${tip.sub ? `. ${tip.sub}` : ''}`}
          accessibilityLiveRegion="polite"
          style={({ pressed }) => [s.coach, pressed && { opacity: 0.85 }]}
        >
          <Mascot size={54} mood={tip.mood} theme={profile.avatar} />
          <Animated.View style={[s.coachBubble, coachTone, { transform: [{ scale: bubbleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }] }]}>
            <View style={[s.coachTail, { borderRightColor: (coachTone.backgroundColor as string) ?? C.panel2 }]} />
            <Text style={[s.coachText, tip.tone === 'bad' && { color: C.badInk }]} numberOfLines={2}>
              {tip.text}
            </Text>
            {tip.sub ? (
              <View style={s.coachSubRow}>
                {tip.onPress ? <MaterialCommunityIcons name="gesture-tap" size={14} color={C.link} /> : null}
                <Text style={[s.coachSub, tip.onPress && { color: C.link }]} numberOfLines={1}>
                  {tip.sub}
                </Text>
              </View>
            ) : null}
            <View style={[s.coachBar, { opacity: tip.progress > 0 ? 1 : 0 }]}>
              <View style={[s.coachFill, { width: `${Math.round(tip.progress * 100)}%` }]} />
            </View>
          </Animated.View>
          {!e.counting && !e.resting && countdown === 0 && (
            <Pressable
              onPress={() => setDemoOpen(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Show how to do ${exercise.name}`}
              style={({ pressed }) => [s.demoBtn, pressed && { opacity: 0.8 }]}
            >
              <MaterialCommunityIcons name="play-circle" size={22} color={C.link} />
              <Text style={s.demoBtnText}>Demo</Text>
            </Pressable>
          )}
        </Pressable>
        <View style={s.statRow}>
          {stats.map((st) => (
            <StatTile key={st.label} small label={st.label} value={st.value} color={st.color} bg={st.bg} icon={st.icon} />
          ))}
        </View>
        <View style={s.actions}>
          <Button
            style={{ flex: 1 }}
            icon={e.counting ? 'pause' : 'play'}
            label={e.counting ? 'Pause' : e.hasProgress ? 'Resume' : 'Start'}
            onPress={toggleStart}
            disabled={e.resting || countdown > 0}
          />
          {exercise.kind === 'monitor' && (
            <Button variant="outline" icon="monitor-dashboard" sublabel="Desk" accessibilityLabel="Desk mode: dark, silent and battery friendly" onPress={() => setDeskSheet(true)} />
          )}
          <Button variant="outline" icon="flag-checkered" sublabel="Finish" accessibilityLabel="Finish and save" onPress={finish} />
          <Button variant="outline" icon="dots-horizontal" sublabel="More" accessibilityLabel="More options" onPress={() => setMenuOpen(true)} />
        </View>
      </View>

      <toast.Toast bottom={200} />

      <Sheet visible={deskSheet} onClose={() => setDeskSheet(false)}>
        <View style={{ gap: 12 }}>
          <Text style={s.menuLabel}>Desk mode</Text>
          {DESK_TIPS.map((t) => (
            <View key={t.text} style={s.placeRow}>
              <View style={s.placeIcon}>
                <MaterialCommunityIcons name={t.icon} size={22} color={C.link} />
              </View>
              <Text style={[s.cueText, { flex: 1 }]}>{t.text}</Text>
            </View>
          ))}
          <Text style={s.placeTitle}>How long?</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[30, 60, 120].map((m) => (
              <Chip key={m} label={m < 60 ? `${m} min` : `${m / 60} h`} selected={deskMinutes === m} onPress={() => setDeskMinutes(m)} accessibilityLabel={`${m} minutes`} />
            ))}
          </View>
          <Button
            label="Start desk mode"
            icon="monitor-dashboard"
            onPress={() => {
              setDeskSheet(false);
              setDesk(true);
              if (!engine.counting && !engine.resting && countdown === 0) toggleStart();
            }}
          />
        </View>
      </Sheet>

      {desk && <StatusBar hidden />}
      {desk && (
        <Pressable
          style={s.desk}
          onPress={() => setDesk(false)}
          accessibilityRole="button"
          accessibilityLabel={`Desk mode. ${deskStatus.label}. Tap to exit desk mode`}
        >
          <View style={[s.deskDot, { backgroundColor: deskStatus.color }]} />
          <Text style={[s.deskStatus, { color: deskStatus.color }]}>{deskStatus.label}</Text>
          <Text style={[s.deskTime, tabular]}>{e.setProgress}</Text>
          {e.goodPercent != null && <Text style={s.deskSub}>{e.goodPercent}% good posture</Text>}
          <Text style={s.deskHint}>Keep Pip Coach open. Android pauses the camera if you leave the app.{'\n'}Tap anywhere to exit desk mode.</Text>
        </Pressable>
      )}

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
            icon="play-circle-outline"
            label="How to do it"
            hint="Watch a quick demo of perfect form"
            onPress={() => {
              setMenuOpen(false);
              setDemoOpen(true);
            }}
          />
          <MenuItem
            icon={talkLevel === 'quiet' ? 'volume-low' : talkLevel === 'normal' ? 'volume-medium' : 'volume-high'}
            label={`Pip talks: ${TALK_LABEL[talkLevel]}`}
            hint={`${TALK_HINT[talkLevel]} · tap to change`}
            onPress={() => {
              const next = TALK_LEVELS[(TALK_LEVELS.indexOf(talkLevel) + 1) % TALK_LEVELS.length];
              nav.updateSettings({ ...nav.settings, coachTalk: next });
              toast.show(`Pip talks: ${TALK_LABEL[next]}`, 'account-voice');
            }}
          />
          <MenuItem
            icon="cellphone-link"
            label="Where to put my phone"
            hint="Quick tips for an easy setup"
            onPress={() => {
              setMenuOpen(false);
              setPlaceOpen(true);
            }}
          />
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
            icon="bug-outline"
            label="Report a problem"
            hint="Wrong count, tracking or anything odd"
            onPress={() => {
              setMenuOpen(false);
              if (engine.counting) engine.pause();
              setFeedbackOpen(true);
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

      <FeedbackSheet
        visible={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        where={`workout:${exercise.id} reps=${e.reps} quality=${e.quality.toFixed(2)} seen=${e.ctx.seen ?? '?'} camera=${facing}`}
      />

      <Sheet visible={placeOpen} onClose={closePlacement}>
        <View style={{ gap: 12 }}>
          <Text style={s.menuLabel}>Setting up your phone</Text>
          {PLACEMENT_TIPS.map((t) => (
            <View key={t.title} style={s.placeRow}>
              <View style={s.placeIcon}>
                <MaterialCommunityIcons name={t.icon} size={22} color={C.link} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.placeTitle}>{t.title}</Text>
                <Text style={s.cueText}>{t.text}</Text>
              </View>
            </View>
          ))}
          <Button label="Got it" icon="check" onPress={closePlacement} />
        </View>
      </Sheet>

      <Sheet visible={demoOpen} onClose={() => setDemoOpen(false)}>
        <View style={{ gap: 12 }}>
          <Text style={s.menuLabel}>How to do it: {exercise.name}</Text>
          <DemoCard exerciseId={exercise.id} height={230} />
          {exercise.cues.slice(0, 3).map((c) => (
            <View key={c} style={s.cueRow}>
              <MaterialCommunityIcons name="check-circle-outline" size={18} color={C.good} />
              <Text style={s.cueText}>{c}</Text>
            </View>
          ))}
          <Button label="Got it" icon="check" onPress={() => setDemoOpen(false)} />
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

const s = themed(() => StyleSheet.create({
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
  flash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 10, borderRadius: 4 },
  panel: { backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.line, padding: 12, gap: 9, ...SHADOW.md },
  statRow: { flexDirection: 'row', gap: 6 },
  repStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, height: '100%', backgroundColor: C.panel2, borderRadius: R.md, paddingHorizontal: 12 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.warnSoft, borderRadius: 8, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 5 },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipNow: { backgroundColor: C.badSoft },
  chipText: { color: C.text, fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
  demoBtn: { alignItems: 'center', justifyContent: 'center', width: 52, height: 60, gap: 1 },
  demoBtnText: { color: C.link, fontSize: 11, fontWeight: '800' },
  cueRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  desk: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  deskDot: { width: 14, height: 14, borderRadius: 7 },
  deskStatus: { fontSize: 30, fontWeight: '900' },
  deskTime: { color: '#6E6E6E', fontSize: 20, fontWeight: '800' },
  deskSub: { color: '#6E6E6E', fontSize: 15, fontWeight: '700' },
  deskHint: { position: 'absolute', bottom: 48, left: 32, right: 32, color: '#4A4A4A', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  placeIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  placeTitle: { color: C.text, fontSize: 15, fontWeight: '800' },
  cueText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 20 },
  counterPill: { flexDirection: 'row', alignItems: 'baseline', gap: 3, marginTop: 4, backgroundColor: C.scrim, borderRadius: R.pill, borderWidth: 1.5, borderColor: C.glassLine, paddingHorizontal: 14, paddingVertical: 4, ...SHADOW.sm },
  counterValue: { color: C.onDark, fontSize: 28, lineHeight: 34, fontWeight: '900' },
  counterTarget: { color: C.onDarkMuted, fontSize: 15, fontWeight: '800' },
  counterLabel: { color: C.onDarkMuted, fontSize: 12, fontWeight: '800', marginLeft: 3 },
  coach: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 74 },
  coachBubble: { flex: 1, height: 66, borderRadius: R.lg, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, justifyContent: 'center' },
  coachInfo: { backgroundColor: C.panel2 },
  coachGood: { backgroundColor: C.goodSoft },
  coachBad: { backgroundColor: C.badSoft },
  coachTail: { position: 'absolute', left: -7, top: 24, width: 0, height: 0, borderTopWidth: 7, borderBottomWidth: 7, borderRightWidth: 8, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  coachText: { color: C.text, fontSize: 14, lineHeight: 18, fontWeight: '800' },
  coachSubRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  coachSub: { color: C.muted, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  coachBar: { position: 'absolute', left: 12, right: 12, bottom: 5, height: 4, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.08)', overflow: 'hidden' },
  coachFill: { height: '100%', backgroundColor: C.good },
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
}));
