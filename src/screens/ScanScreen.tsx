import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission } from 'react-native-vision-camera';

import { PoseCamera, type PoseFrame } from '../camera/PoseCamera';
import { SetupGhost } from '../camera/SetupGhost';
import { LiveSkeletonView, usePointStore } from '../camera/LivePoints';
import { Mascot } from '../components/Mascot';
import { SkeletonReplay } from '../components/SkeletonReplay';
import { Text } from '../components/Text';
import { Button, Caption, Card, FadeSlideIn, Header, ProgressRing } from '../components/ui';
import type { RepClip } from '../core/engine';
import { StillnessDetector } from '../core/gestures';
import { type Pt, decodeMoveNet } from '../core/landmarks';
import { SetupDebouncer } from '../core/setup';
import {
  METRICS,
  type MetricId,
  type ScanPhase,
  type ScanRecord,
  averagePose,
  compareScans,
  fixFor,
  flatten,
  ratingLabel,
  scanSetup,
  scoreScan,
} from '../core/postureScan';
import { ROUTINES } from '../core/routines';
import { useNav } from '../navigation';
import { Coach } from '../services/coach';
import { addScan, loadScans } from '../services/storage';
import { C, R, S, SHADOW, T, scoreColor, tabular, themed } from '../theme';

const CAPTURE_MS = 2000;
const STEP_TEXT: Record<ScanPhase, { title: string; how: string }> = {
  front: { title: 'Step 1 of 2: face me', how: 'Sit or stand as you normally do, facing the camera.' },
  side: { title: 'Step 2 of 2: turn sideways', how: 'Turn side-on to the camera. Keep sitting or standing naturally.' },
};
/** Joints to colour red on the snapshot for each metric that isn't good. */
const METRIC_JOINTS: Record<MetricId, number[]> = {
  forwardHead: [3, 4, 5, 6],
  slouch: [5, 6, 11, 12],
  shoulderTilt: [5, 6],
  headTilt: [0, 1, 2],
  hipTilt: [11, 12],
};

/**
 * 20-second Posture Scan: Pip guides a still capture facing the camera and one side-on,
 * then shows a Posture Score, what each number means, a before/after vs the last scan and a fix.
 * Only keypoints are kept; no photo or video is ever saved.
 */
export function ScanScreen() {
  useKeepAwake();
  const nav = useNav();
  const { settings, profile } = nav;
  const coach = useMemo(() => new Coach(settings.voice, settings.haptics), [settings.voice, settings.haptics]);
  useEffect(() => () => coach.stop(), [coach]);
  const { hasPermission, requestPermission } = useCameraPermission();

  const [phase, setPhase] = useState<ScanPhase | 'result'>('front');
  // Points go to a small store so only the skeleton redraws each frame, not the whole screen.
  const points = usePointStore();
  const [cam, setCam] = useState<'front' | 'back'>('front');
  const shownProgress = useRef(0);
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ w: 0, h: 0 });
  const [hint, setHint] = useState('Step in front of the camera');
  const [ok, setOk] = useState(false);
  const [progress, setProgress] = useState(0);
  const [record, setRecord] = useState<ScanRecord | null>(null);
  const [previous, setPrevious] = useState<ScanRecord | null>(null);

  const still = useRef(new StillnessDetector()).current;
  const captured = useRef<{ front: Pt[] | null; side: Pt[] | null }>({ front: null, side: null });
  const capture = useRef<{ frames: Pt[][]; ms: number } | null>(null);
  const lastAt = useRef<number | null>(null);
  const step = useRef<(p: Pt[] | null, dt: number) => void>(() => {});

  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, [hasPermission, requestPermission]);

  useEffect(() => {
    if (phase === 'result') return;
    coach.say(STEP_TEXT[phase].how, true);
  }, [phase, coach]);

  const finish = useCallback(async () => {
    const { front, side } = captured.current;
    const result = scoreScan(front, side);
    const rec: ScanRecord = {
      id: `${Date.now()}-scan`,
      date: new Date().toISOString(),
      score: result.score,
      metrics: result.metrics,
      front: flatten(front),
      side: flatten(side),
    };
    const before = await loadScans();
    setPrevious(before[0] ?? null);
    await addScan(rec);
    setRecord(rec);
    setPhase('result');
    coach.say(`Your posture score is ${rec.score}.`, true);
    coach.signal('workoutDone');
  }, [coach]);

  const hintDeb = useRef(new SetupDebouncer<{ ok: boolean; hint: string }>()).current;

  // State machine for one view: get set up → hold still → capture ~2 s → next view.
  step.current = (p, dt) => {
    if (phase === 'result') return;
    const chk = scanSetup(p, phase);
    // The shown/spoken hint is debounced so it doesn't flicker; capture still uses the live check.
    const shown = hintDeb.update(chk, dt);
    if (shown.hint !== hint) {
      setHint(shown.hint);
      if (!capture.current) coach.say(shown.hint);
    }
    if (chk.ok !== ok) setOk(chk.ok);

    if (capture.current) {
      if (!chk.ok || !p) {
        capture.current = null; // moved out of position: start this view again
        shownProgress.current = 0;
        setProgress(0);
        still.reset();
        return;
      }
      capture.current.frames.push(p);
      capture.current.ms += dt;
      // Update the bar in 5% steps instead of on every frame.
      const pr = Math.round(Math.min(1, capture.current.ms / CAPTURE_MS) * 20) / 20;
      if (pr !== shownProgress.current) {
        shownProgress.current = pr;
        setProgress(pr);
      }
      if (capture.current.ms >= CAPTURE_MS) {
        captured.current[phase] = averagePose(capture.current.frames);
        capture.current = null;
        still.reset();
        shownProgress.current = 0;
        setProgress(0);
        coach.signal('setDone');
        if (phase === 'front') setPhase('side');
        else finish();
      }
      return;
    }
    if (chk.ok && still.update(p, true, dt)) capture.current = { frames: [], ms: 0 };
    else if (!chk.ok) still.update(null, false, dt);
  };

  const onPose = useCallback((f: PoseFrame) => {
    const now = Date.now();
    const dt = lastAt.current == null ? 33 : now - lastAt.current;
    lastAt.current = now;
    setFrame((cur) => (cur.w === f.frameWidth && cur.h === f.frameHeight ? cur : { w: f.frameWidth, h: f.frameHeight }));
    const p = decodeMoveNet(f.keypoints, f.frameWidth, f.frameHeight);
    points.set(p);
    step.current(p, dt);
  }, [points]);

  const restart = () => {
    captured.current = { front: null, side: null };
    capture.current = null;
    still.reset();
    setRecord(null);
    shownProgress.current = 0;
    setProgress(0);
    setPhase('front');
  };

  if (!hasPermission) {
    return (
      <SafeAreaView style={[s.screen, s.center]}>
        <Mascot size={76} mood="coaching" theme={profile.avatar} />
        <Text style={T.title}>Camera access needed</Text>
        <Text style={s.muted}>The scan uses your camera to find 17 body points. No photo or video is saved.</Text>
        <Button label="Allow camera" onPress={() => Linking.openSettings()} />
        <Button label="Go back" variant="outline" onPress={nav.back} />
      </SafeAreaView>
    );
  }

  if (phase === 'result' && record) return <Results record={record} previous={previous} onAgain={restart} />;

  const capturing = progress > 0;
  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={s.stage} onLayout={(e) => setView({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <PoseCamera facing={cam} isActive={phase !== 'result'} onPose={onPose} />
        {!capturing && <SetupGhost width={view.w} height={view.h} view="upper" facing={phase === 'side' ? 'side' : 'front'} ok={ok} />}
        <LiveSkeletonView store={points} frameWidth={frame.w} frameHeight={frame.h} viewWidth={view.w} viewHeight={view.h} mirrored={cam === 'front'} showNeck />
        <View style={s.topBar}>
          <Pressable onPress={nav.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={s.backCircle}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={C.onDark} />
          </Pressable>
          <View style={s.stepPill}>
            <Text style={s.stepText}>{STEP_TEXT[phase as ScanPhase].title}</Text>
          </View>
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={() => {
              lastAt.current = null;
              setCam((c) => (c === 'front' ? 'back' : 'front'));
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={cam === 'front' ? 'Switch to the back camera (someone else holds the phone)' : 'Switch to the front camera'}
            style={s.backCircle}
          >
            <MaterialCommunityIcons name="camera-flip-outline" size={22} color={C.onDark} />
          </Pressable>
        </View>
      </View>

      <View style={s.panel}>
        <View style={s.coach} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Pip says: ${capturing ? 'Hold still, scanning' : hint}`}>
          <Mascot size={54} mood={ok ? 'happy' : 'coaching'} theme={profile.avatar} />
          <View style={[s.bubble, { backgroundColor: ok ? C.goodSoft : C.panel2 }]}>
            <Text style={s.bubbleText} numberOfLines={2}>
              {capturing ? 'Hold still… scanning 📸' : hint}
            </Text>
            <Text style={s.bubbleSub} numberOfLines={1}>
              {STEP_TEXT[phase as ScanPhase].how}
            </Text>
            <View style={s.bar}>
              <View style={[s.fill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
          </View>
        </View>
        <Text style={s.note}>Screening only, not a medical assessment. For a fair before/after, put the phone in the same spot each time. No photo or video is saved.</Text>
      </View>
    </SafeAreaView>
  );
}

function Results({ record, previous, onAgain }: { record: ScanRecord; previous: ScanRecord | null; onAgain: () => void }) {
  const nav = useNav();
  const [w, setW] = useState(0);
  const cmp = previous ? compareScans(previous, record) : null;
  const fix = ROUTINES[fixFor(record.metrics)];
  const headline = record.score >= 85 ? 'Great posture!' : record.score >= 65 ? 'Pretty good, a few things to work on' : 'Your posture needs some love';

  const snapshot = (pts: number[] | null, view: 'front' | 'side'): RepClip | null => {
    if (!pts) return null;
    const hl = record.metrics.filter((m) => m.rating !== 'good' && METRICS[m.id].view === view).flatMap((m) => METRIC_JOINTS[m.id]);
    return { score: record.score, faults: [], frames: [{ pts, hl }] };
  };
  const front = snapshot(record.front, 'front');
  const side = snapshot(record.side, 'side');

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header title="Posture Scan" onBack={nav.back} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn>
          <Card style={s.hero}>
            <Mascot size={68} mood={record.score >= 85 ? 'cheer' : record.score >= 65 ? 'proud' : 'coaching'} theme={nav.profile.avatar} />
            <View style={{ flex: 1, gap: 4 }}>
              <Caption icon="human-handsup">Posture Score</Caption>
              <Text style={T.headline}>{headline}</Text>
              {cmp && (
                <View style={[s.delta, { backgroundColor: cmp.score >= 0 ? C.goodSoft : C.warnSoft }]}>
                  <MaterialCommunityIcons name={cmp.score >= 0 ? 'arrow-up-bold' : 'arrow-down-bold'} size={14} color={cmp.score >= 0 ? C.good : C.warn} />
                  <Text style={[s.deltaText, { color: cmp.score >= 0 ? C.good : C.warn }]}>
                    {cmp.score === 0 ? 'Same as last scan' : `${cmp.score > 0 ? '+' : ''}${cmp.score} vs last scan`}
                  </Text>
                </View>
              )}
            </View>
            <ProgressRing progress={record.score / 100} size={92} color={scoreColor(record.score)} accessibilityLabel={`Posture score ${record.score} out of 100`}>
              <Text style={[s.score, tabular, { color: scoreColor(record.score) }]}>{record.score}</Text>
            </ProgressRing>
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={60}>
          <Card style={{ gap: S.md }}>
            <Caption icon="ruler">Your measurements</Caption>
            {record.metrics.map((m) => {
              const info = METRICS[m.id];
              const d = cmp?.metrics.find((x) => x.id === m.id)?.delta;
              const color = m.rating === 'good' ? C.good : m.rating === 'fair' ? C.warn : C.bad;
              return (
                <View key={m.id} style={{ gap: 4 }} accessible accessibilityLabel={`${info.label}: ${m.value} degrees, ${ratingLabel[m.rating]}`}>
                  <View style={s.metricHead}>
                    <Text style={s.metricLabel}>{info.label}</Text>
                    <Text style={[s.metricValue, tabular]}>{m.value}°</Text>
                    {d != null && d !== 0 && (
                      <Text style={[s.metricDelta, { color: d < 0 ? C.good : C.warn }]}>
                        {d < 0 ? '▼' : '▲'} {Math.abs(d)}°
                      </Text>
                    )}
                    <View style={[s.chip, { backgroundColor: color + '22' }]}>
                      <Text style={[s.chipText, { color }]}>{ratingLabel[m.rating]}</Text>
                    </View>
                  </View>
                  <View style={s.mBar}>
                    <View style={[s.mFill, { width: `${m.score}%`, backgroundColor: color }]} />
                  </View>
                  <Text style={s.muted}>{info.what}</Text>
                </View>
              );
            })}
          </Card>
        </FadeSlideIn>

        {(front || side) && (
          <FadeSlideIn delay={110}>
            <Card style={{ gap: S.sm }}>
              <Caption icon="human-male">What I saw</Caption>
              <View style={s.snaps} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
                {w > 0 && front && <SkeletonReplay clip={front} width={side ? (w - 10) / 2 : w} height={200} mirrored label="Front" badge=" " showNeck />}
                {w > 0 && side && <SkeletonReplay clip={side} width={front ? (w - 10) / 2 : w} height={200} mirrored label="Side" badge=" " showNeck />}
              </View>
              <Text style={s.muted}>Red joints mark the areas to work on. Only body points were saved.</Text>
            </Card>
          </FadeSlideIn>
        )}

        <FadeSlideIn delay={160}>
          <View style={s.fix}>
            <Text style={s.fixTitle}>{fix.title}</Text>
            <Text style={s.fixWhy}>{fix.why}</Text>
            <Button
              label="Start the fix"
              icon="play"
              variant="outline"
              onPress={() => nav.replace({ name: 'workout', exerciseId: fix.steps[0].exerciseId, run: { routine: fix, index: 0 } })}
            />
          </View>
        </FadeSlideIn>

        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Button label="Scan again" icon="refresh" variant="outline" onPress={onAgain} style={{ flex: 1 }} />
          <Button label="Done" icon="check" onPress={nav.back} style={{ flex: 1 }} />
        </View>
        <Text style={s.note}>Screening only, not a medical assessment. If you have pain, check with a health professional.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  muted: { color: C.muted, fontSize: 13, lineHeight: 18 },
  stage: { flex: 1, overflow: 'hidden', backgroundColor: C.ink },
  topBar: { position: 'absolute', top: 10, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.scrim, alignItems: 'center', justifyContent: 'center' },
  stepPill: { backgroundColor: C.scrim, borderRadius: R.pill, paddingHorizontal: 14, paddingVertical: 8 },
  stepText: { color: C.onDark, fontSize: 14, fontWeight: '800' },
  panel: { backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.line, padding: 12, gap: 8, ...SHADOW.md },
  coach: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 78 },
  bubble: { flex: 1, height: 72, borderRadius: R.lg, paddingHorizontal: 12, paddingTop: 8, justifyContent: 'center' },
  bubbleText: { color: C.text, fontSize: 15, lineHeight: 19, fontWeight: '800' },
  bubbleSub: { color: C.muted, fontSize: 12, fontWeight: '700', marginTop: 2 },
  bar: { position: 'absolute', left: 12, right: 12, bottom: 6, height: 5, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.08)', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: C.good },
  note: { color: C.muted, fontSize: 11, textAlign: 'center' },
  content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.md },
  hero: { flexDirection: 'row', alignItems: 'center', gap: S.md, ...SHADOW.md },
  score: { fontSize: 30, fontWeight: '900' },
  delta: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 3 },
  deltaText: { fontSize: 12, fontWeight: '800' },
  metricHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricLabel: { flex: 1, color: C.text, fontSize: 15, fontWeight: '800' },
  metricValue: { color: C.text, fontSize: 15, fontWeight: '800' },
  metricDelta: { fontSize: 12, fontWeight: '800' },
  chip: { borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 2 },
  chipText: { fontSize: 11, fontWeight: '900' },
  mBar: { height: 6, borderRadius: 3, backgroundColor: C.panel2, overflow: 'hidden' },
  mFill: { height: '100%', borderRadius: 3 },
  snaps: { flexDirection: 'row', gap: 10 },
  fix: { backgroundColor: C.accent, borderRadius: R.xl, padding: S.lg, gap: S.sm, ...SHADOW.accent },
  fixTitle: { color: C.accentInk, fontSize: 19, fontWeight: '900' },
  fixWhy: { color: 'rgba(255,255,255,0.92)', fontSize: 14, lineHeight: 20 },
}));
