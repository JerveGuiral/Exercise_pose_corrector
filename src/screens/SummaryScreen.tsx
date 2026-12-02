import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Confetti } from '../components/Confetti';
import { DemoCard } from '../components/DemoCard';
import { Mascot } from '../components/Mascot';
import { ShareSheet } from '../components/ShareCard';
import { SkeletonReplay } from '../components/SkeletonReplay';
import { Button, Caption, Card, FadeSlideIn, Header, ProgressRing, RepBars, Sheet, StatTile } from '../components/ui';
import { exerciseById } from '../core/exercises';
import { BADGES, computeStreak } from '../core/habits';
import { describeStep, estimateMinutes, fixRoutineFor } from '../core/routines';
import { GIFTS } from '../core/rewards';
import { xpGain } from '../core/xp';
import { type SessionRecord, formatDuration } from '../core/models';
import { TIPS } from '../core/tips';
import { type RoutineRun, useNav } from '../navigation';
import { type ReplayData, loadHistory, loadReplay } from '../services/storage';
import { C, SHADOW, scoreColor, tabular, themed } from '../theme';
import { Text } from '../components/Text';

export function SummaryScreen({
  record,
  fromHistory,
  newBadges,
  run,
  levelUps,
}: {
  record: SessionRecord;
  fromHistory?: boolean;
  newBadges?: string[];
  run?: RoutineRun;
  levelUps?: string[];
}) {
  const unlocked = BADGES.filter((b) => newBadges?.includes(b.id));
  const [replay, setReplay] = useState<ReplayData | null>(null);
  const [replayW, setReplayW] = useState(0);
  const [sharing, setSharing] = useState(false);
  /** Fault the user tapped for a "Why?" explanation. */
  const [why, setWhy] = useState<string | null>(null);
  const [whyW, setWhyW] = useState(0);
  const [xp, setXp] = useState<ReturnType<typeof xpGain> | null>(null);
  useEffect(() => {
    if (fromHistory) return;
    loadHistory().then((h) => setXp(xpGain(h.filter((r) => r.id !== record.id), record)));
  }, [record, fromHistory]);
  const [streak, setStreak] = useState(0);
  useEffect(() => {
    loadHistory().then((h) => setStreak(computeStreak(h).days));
  }, []);
  useEffect(() => {
    loadReplay(record.id).then(setReplay);
  }, [record.id]);
  const nav = useNav();
  const e = exerciseById(record.exerciseId);
  const s = record.score;
  const headline = s == null ? 'Session saved' : s >= 85 ? 'Great form' : s >= 70 ? 'Solid work' : 'Keep practicing';
  const faults = Object.entries(record.tally ?? {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const amountLabel = e.kind === 'reps' ? 'Reps' : e.kind === 'hold' ? 'Held' : 'Tracked';
  const amount = e.kind === 'reps' ? String(record.amount) : formatDuration(record.amount * 1000);

  // Compare with earlier sessions of the same exercise.
  const [earlier, setEarlier] = useState<SessionRecord[] | null>(null);
  useEffect(() => {
    loadHistory().then((all) =>
      setEarlier(all.filter((r) => r.exerciseId === record.exerciseId && r.id !== record.id && r.date < record.date)),
    );
  }, [record]);
  const last = earlier?.[0];
  const prevBest = earlier?.reduce<number | null>((m, r) => (r.score != null && (m == null || r.score > m) ? r.score : m), null) ?? null;
  const isBest = s != null && earlier != null && earlier.length > 0 && (prevBest == null || s > prevBest);
  const scoreDelta = s != null && last?.score != null ? s - last.score : null;
  const amountDelta = last ? record.amount - last.amount : null;
  const goHome = () => (fromHistory ? nav.back() : nav.switchTab(run?.plan ? 'plan' : 'home'));
  const fix = e.kind === 'monitor' && (faults.length > 0 || (s != null && s < 85)) ? fixRoutineFor(record) : null;
  const startFix = () => {
    if (!fix) return;
    nav.replace({ name: 'workout', exerciseId: fix.steps[0].exerciseId, run: { routine: fix, index: 0 } });
  };
  const showWorst = replay?.worst && replay.best && replay.worst.score < replay.best.score;
  const levelUp = !!xp && xp.after.level > xp.before.level;
  // A gift box waits on Today for any level crossed in this session.
  const newGift = levelUp ? GIFTS.find((g) => g.trigger.kind === 'level' && g.trigger.n > xp!.before.level && g.trigger.n <= xp!.after.level) : undefined;
  const celebrate = !fromHistory && (isBest || unlocked.length > 0 || levelUp || (s ?? 0) >= 85);
  useEffect(() => {
    if (celebrate) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [celebrate]);

  return (
    <SafeAreaView style={st.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header
        title={e.name}
        onBack={goHome}
        right={
          <Button icon="share-variant" variant="outline" onPress={() => setSharing(true)} accessibilityLabel="Share this session" />
        }
      />
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn delay={20}>
          <Card style={st.hero}>
            <Mascot size={72} mood={celebrate ? 'cheer' : s == null || s >= 75 ? 'proud' : 'coaching'} theme={nav.profile.avatar} />
            <View style={{ flex: 1, gap: 3 }}>
              <Caption>Session summary</Caption>
              <Text style={st.headline}>{headline}</Text>
            </View>
            <ScoreRing score={s} />
          </Card>
        </FadeSlideIn>

        {xp && xp.gained > 0 && (
          <FadeSlideIn delay={30}>
            <XpCard xp={xp} />
          </FadeSlideIn>
        )}

        {levelUp && (
          <FadeSlideIn delay={35}>
            <View style={st.levelCard} accessibilityRole="alert">
              <Mascot size={84} mood="cheer" theme={nav.profile.avatar} />
              <View style={{ flex: 1 }}>
                <Text style={st.levelTitle}>Pip reached level {xp!.after.level}!</Text>
                <Text style={st.levelSub}>{newGift ? '🎁 You earned a gift! Open it on the Today screen.' : 'You two are getting stronger together 💪'}</Text>
              </View>
            </View>
          </FadeSlideIn>
        )}

        {run && (
          <FadeSlideIn delay={40}>
            <View style={st.done} accessibilityRole="alert">
              <MaterialCommunityIcons name="check-decagram" size={26} color={C.good} />
              <View style={{ flex: 1 }}>
                <Text style={st.pbTitle}>{run.plan ? 'Plan session complete!' : `${run.routine.title} complete!`}</Text>
                <Text style={st.pbSub}>
                  {run.routine.steps.length} exercises done. This screen shows your last one, {e.name.toLowerCase()}.
                </Text>
              </View>
            </View>
          </FadeSlideIn>
        )}

        {levelUps && levelUps.length > 0 && (
          <FadeSlideIn delay={45}>
            <View style={st.levelUp} accessibilityRole="alert">
              <MaterialCommunityIcons name="arrow-up-bold-circle" size={26} color={C.link} />
              <View style={{ flex: 1 }}>
                <Text style={st.pbTitle}>Level up!</Text>
                <Text style={st.pbSub}>
                  Two clean sessions in a row on {levelUps.map((id) => exerciseById(id).name.toLowerCase()).join(', ')}. Your plan targets go up next time.
                </Text>
              </View>
            </View>
          </FadeSlideIn>
        )}

        {isBest && (
          <FadeSlideIn delay={50}>
            <View style={st.pb} accessibilityRole="alert">
              <MaterialCommunityIcons name="trophy" size={24} color={C.warn} />
              <View style={{ flex: 1 }}>
                <Text style={st.pbTitle}>New personal best!</Text>
                <Text style={st.pbSub}>
                  Your best {e.shortName.toLowerCase()} form yet{prevBest != null ? ` (previous best ${prevBest})` : ''}.
                </Text>
              </View>
            </View>
          </FadeSlideIn>
        )}

        {unlocked.length > 0 && (
          <FadeSlideIn delay={55}>
            <Card style={{ gap: 10 }}>
              <Caption>{unlocked.length === 1 ? 'Badge unlocked' : 'Badges unlocked'}</Caption>
              {unlocked.map((b) => (
                <View key={b.id} style={st.badge} accessible accessibilityLabel={`Badge unlocked: ${b.title}. ${b.description}`}>
                  <View style={st.badgeIcon}>
                    <MaterialCommunityIcons name={b.icon as React.ComponentProps<typeof MaterialCommunityIcons>['name']} size={24} color={C.accentInk} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.faultTitle}>{b.title}</Text>
                    <Text style={st.pbSub}>{b.description}</Text>
                  </View>
                </View>
              ))}
            </Card>
          </FadeSlideIn>
        )}

        {last && (scoreDelta != null || amountDelta != null) && (
          <FadeSlideIn delay={60}>
            <Card style={st.compare}>
              <Caption icon="compare-horizontal">Vs last time</Caption>
              <View style={st.compareRow}>
                {scoreDelta != null && <Delta label="Form" value={scoreDelta} />}
                {amountDelta != null && <Delta label={amountLabel} value={amountDelta} format={e.kind === 'reps' ? undefined : (v) => `${v}s`} />}
              </View>
            </Card>
          </FadeSlideIn>
        )}

        <FadeSlideIn delay={80}>
          <View style={st.row}>
            <StatTile label={amountLabel} value={amount} />
            <StatTile label="Sets" value={String(record.sets)} />
            <StatTile label="Time" value={formatDuration(record.durationMs)} />
          </View>
        </FadeSlideIn>

        {record.repScores?.length > 0 && (
          <FadeSlideIn delay={130}>
            <Card style={{ gap: 10 }}>
              <Caption icon="chart-bar">Score per rep</Caption>
              <RepBars scores={record.repScores} height={84} max={40} />
            </Card>
          </FadeSlideIn>
        )}

        {(record.unscored ?? 0) > 0 && (
          <FadeSlideIn delay={135}>
            <Card style={st.unscored}>
              <MaterialCommunityIcons name="eye-off-outline" size={22} color={C.muted} />
              <Text style={[st.muted, { flex: 1 }]}>
                {record.unscored} {record.unscored === 1 ? 'rep was' : 'reps were'} counted but not scored. I couldn&apos;t see you clearly enough to judge form fairly. More light or a little more distance helps.
              </Text>
            </Card>
          </FadeSlideIn>
        )}

        {replay?.best && (
          <FadeSlideIn delay={150}>
            <Card style={{ gap: 10 }}>
              <Caption icon="motion-play-outline">Replay your form</Caption>
              <View style={st.replayRow} onLayout={(ev) => setReplayW(ev.nativeEvent.layout.width)}>
                {replayW > 0 && (
                  <>
                    <SkeletonReplay
                      clip={replay.best}
                      mirrored={replay.mirrored}
                      label="Best rep"
                      width={showWorst ? (replayW - 10) / 2 : replayW}
                      height={showWorst ? 220 : 240}
                    />
                    {showWorst && replay.worst && (
                      <SkeletonReplay clip={replay.worst} mirrored={replay.mirrored} label="Needs work" width={(replayW - 10) / 2} height={220} />
                    )}
                  </>
                )}
              </View>
              <Text style={st.muted}>
                {showWorst && replay.worst?.faults.length
                  ? `Red joints show where your form slipped: ${replay.worst.faults.map((f) => (e.faults[f] ?? f).toLowerCase()).join(', ')}.`
                  : 'Only your skeleton is saved, never video.'}
              </Text>
            </Card>
          </FadeSlideIn>
        )}

        {fix && (
          <FadeSlideIn delay={170}>
            <View style={st.fix}>
              <View style={st.fixHead}>
                <View style={st.fixIcon}>
                  <MaterialCommunityIcons name="auto-fix" size={24} color={C.accentInk} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={st.fixCaption}>FIX IT NOW · ABOUT {estimateMinutes(fix.steps)} MIN</Text>
                  <Text style={st.fixTitle}>{fix.title}</Text>
                </View>
              </View>
              <Text style={st.fixWhy}>{fix.why}</Text>
              <View style={{ gap: 4 }}>
                {fix.steps.map((stp, i) => (
                  <Text key={i} style={st.fixStep}>
                    {i + 1}. {exerciseById(stp.exerciseId).name} · {describeStep(stp)}
                  </Text>
                ))}
              </View>
              <Button label="Start the fix" icon="play" variant="outline" onPress={startFix} />
            </View>
          </FadeSlideIn>
        )}

        <FadeSlideIn delay={180}>
          <View style={{ gap: 10 }}>
            <Caption icon="target">Focus next time</Caption>
            {faults.length === 0 ? (
              <Card style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <MaterialCommunityIcons name="check-decagram" size={22} color={C.good} />
                <Text style={[st.body, { flex: 1 }]}>No form faults detected. Add reps, slow the tempo, or add weight to keep progressing.</Text>
              </Card>
            ) : (
              faults.map(([id, n]) => (
                <Pressable
                  key={id}
                  onPress={() => setWhy(id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${e.faults[id] ?? id}, ${n} times. Tap to see why and how to fix it`}
                  style={({ pressed }) => pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }}
                >
                  <Card style={{ gap: 6 }}>
                    <View style={st.faultHead}>
                      <MaterialCommunityIcons name="alert-circle-outline" size={20} color={C.warn} />
                      <Text style={st.faultTitle}>{e.faults[id] ?? id}</Text>
                      <Text style={st.muted}>{n}×</Text>
                    </View>
                    {TIPS[id] && <Text style={st.muted}>{TIPS[id]}</Text>}
                    <View style={st.whyRow}>
                      <MaterialCommunityIcons name="help-circle-outline" size={16} color={C.link} />
                      <Text style={st.whyLink}>Why? See correct vs yours</Text>
                    </View>
                  </Card>
                </Pressable>
              ))
            )}
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={230}>
          <View style={st.footer}>
            <Button label="Train again" icon="replay" variant="outline" onPress={() => nav.replace({ name: 'workout', exerciseId: e.id })} style={{ flex: 1 }} />
            <Button label="Done" onPress={goHome} style={{ flex: 1 }} />
          </View>
        </FadeSlideIn>
      </ScrollView>
      {celebrate && <Confetti />}
      <Sheet visible={why != null} onClose={() => setWhy(null)}>
        {why && (
          <View style={{ gap: 12 }}>
            <Text style={st.faultTitle}>{e.faults[why] ?? why}</Text>
            <View style={st.whyCompare}>
              <View style={{ flex: 1, gap: 4 }}>
                <DemoCard exerciseId={e.id} height={190} label="Correct" />
              </View>
              {replay?.worst && replay.worst.faults.includes(why) ? (
                <View style={{ flex: 1 }} onLayout={(ev) => setWhyW(ev.nativeEvent.layout.width)}>
                  {whyW > 0 && <SkeletonReplay clip={replay.worst} mirrored={replay.mirrored} label="Yours" width={whyW} height={190} />}
                </View>
              ) : null}
            </View>
            <Text style={st.body}>{TIPS[why] ?? 'Slow the movement down and focus on control.'}</Text>
            <View style={st.whyCue}>
              <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color={C.link} />
              <Text style={[st.body, { flex: 1, fontWeight: '800' }]}>Next time: {WHY_CUE[why] ?? e.cues[0]}</Text>
            </View>
            <Button label="Got it" icon="check" onPress={() => setWhy(null)} />
          </View>
        )}
      </Sheet>

      <ShareSheet visible={sharing} onClose={() => setSharing(false)} record={record} streak={streak} avatar={nav.profile.avatar} />
    </SafeAreaView>
  );
}

/** One short cue to remember for each fault (the tip explains; this is what to think during the rep). */
const WHY_CUE: Record<string, string> = {
  lean: 'Chest proud, sit your hips back.',
  valgus: 'Push your knees out over your toes.',
  sag: 'Squeeze your glutes, belly button in.',
  pike: 'Lower your hips into one straight line.',
  partial: 'Slow down and own the bottom of each rep.',
  toes: 'Longer step, front shin stays vertical.',
  elbow: 'Elbows glued to your ribs.',
  swing: 'Stand still; only your forearm moves.',
  uneven: 'Move both arms together.',
  arch: 'Ribs down, glutes tight.',
  arms: 'Hands all the way overhead.',
  legs: 'Feet wider than your shoulders.',
  head: 'Ears stacked over shoulders.',
  slouch: 'Sit tall on your sit bones.',
  tilt: 'Relax both shoulders down evenly.',
  headtilt: 'Keep your eyes level.',
  down: 'Glide back, don’t nod down.',
  feet: 'Heels close to your hips.',
  trail: 'Other leg stays straight.',
  high: 'Thighs toward parallel.',
  reach: 'Ear toward shoulder, slowly.',
  shrug: 'Shoulders down, away from your ears.',
};

function ScoreRing({ score }: { score: number | null }) {
  const color = scoreColor(score);
  return (
    <ProgressRing progress={(score ?? 0) / 100} color={color} accessibilityLabel={score == null ? 'Form not scored' : `Form score ${score} out of 100`}>
      <Text style={[{ color, fontSize: 30, fontWeight: '900' }, tabular]}>{score ?? '–'}</Text>
      <Caption>Form</Caption>
    </ProgressRing>
  );
}

/** "+45 XP" with the level bar filling from where it was to where it is now. */
function XpCard({ xp }: { xp: ReturnType<typeof xpGain> }) {
  const fill = useRef(new Animated.Value(xp.after.level > xp.before.level ? 0 : xp.before.progress)).current;
  useEffect(() => {
    Animated.timing(fill, { toValue: xp.after.progress, duration: 1100, delay: 300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [fill, xp]);
  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View style={st.xpCard} accessible accessibilityLabel={`Plus ${xp.gained} XP. Level ${xp.after.level}, ${xp.after.into} of ${xp.after.need}.`}>
      <View style={st.xpHead}>
        <Text style={[st.xpGain, tabular]}>+{xp.gained} XP</Text>
        <View style={st.xpLvl}>
          <MaterialCommunityIcons name="star-four-points" size={12} color={C.xpOn} />
          <Text style={st.xpLvlText}>Lv {xp.after.level}</Text>
        </View>
      </View>
      <View style={st.xpBar}>
        <Animated.View style={[st.xpFill, { width }]} />
      </View>
      <Text style={st.xpNote}>
        {xp.after.need - xp.after.into} XP to level {xp.after.level + 1}
      </Text>
    </View>
  );
}

function Delta({ label, value, format }: { label: string; value: number; format?: (v: number) => string }) {
  const up = value > 0;
  const color = value === 0 ? C.muted : up ? C.good : C.warn;
  const text = `${up ? '+' : ''}${format ? format(value) : value}`;
  return (
    <View style={st.delta} accessible accessibilityLabel={`${label} ${value === 0 ? 'same as' : up ? 'up' : 'down'} ${Math.abs(value)} vs last time`}>
      <MaterialCommunityIcons name={value === 0 ? 'minus' : up ? 'arrow-up-bold' : 'arrow-down-bold'} size={18} color={color} />
      <Text style={[st.deltaValue, tabular, { color }]}>{value === 0 ? 'Same' : text}</Text>
      <Text style={st.deltaLabel}>{label}</Text>
    </View>
  );
}

const st = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, ...SHADOW.md },
  headline: { color: C.text, fontSize: 22, lineHeight: 26, fontWeight: '900' },
  row: { flexDirection: 'row', gap: 8 },
  body: { color: C.text, lineHeight: 21 },
  muted: { color: C.muted, lineHeight: 20 },
  faultHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  faultTitle: { flex: 1, color: C.text, fontSize: 16, fontWeight: '800' },
  footer: { flexDirection: 'row', gap: 8, marginTop: 6 },
  pb: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.warnSoft, borderRadius: 18, borderWidth: 1, borderColor: C.warn, padding: 14 },
  pbTitle: { color: C.text, fontSize: 17, fontWeight: '900' },
  pbSub: { color: C.muted, fontSize: 13, marginTop: 1 },
  compare: { gap: 10 },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  whyLink: { color: C.link, fontSize: 13, fontWeight: '800' },
  whyCompare: { flexDirection: 'row', gap: 10 },
  whyCue: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: C.accentSoft, borderRadius: 14, padding: 12 },
  unscored: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  xpCard: { backgroundColor: C.xpSoft, borderRadius: 22, padding: 16, gap: 10 },
  xpHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  xpGain: { color: C.xpInk, fontSize: 28, fontWeight: '900' },
  xpLvl: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.xp, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  xpLvlText: { color: C.xpOn, fontSize: 13, fontWeight: '900' },
  xpBar: { height: 12, borderRadius: 6, backgroundColor: C.panel, overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 6, backgroundColor: C.xp },
  xpNote: { color: C.xpInk, fontSize: 13, fontWeight: '700' },
  levelCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.lemon, borderRadius: 22, padding: 14, borderWidth: 2, borderColor: C.gold },
  levelTitle: { color: C.text, fontSize: 19, fontWeight: '900' },
  levelSub: { color: C.lemonInk, fontSize: 14, fontWeight: '700', marginTop: 2 },
  done: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.goodSoft, borderRadius: 18, borderWidth: 1, borderColor: C.good, padding: 14 },
  levelUp: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.accentSoft, borderRadius: 18, borderWidth: 1, borderColor: C.accent, padding: 14 },
  replayRow: { flexDirection: 'row', gap: 10 },
  fix: { backgroundColor: C.accent, borderRadius: 22, padding: 18, gap: 12, ...SHADOW.accent },
  fixHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fixIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  fixCaption: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  fixTitle: { color: C.accentInk, fontSize: 20, fontWeight: '900' },
  fixWhy: { color: 'rgba(255,255,255,0.92)', fontSize: 14, lineHeight: 20 },
  fixStep: { color: C.accentInk, fontSize: 14, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badgeIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', ...SHADOW.accent },
  compareRow: { flexDirection: 'row', gap: 10 },
  delta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  deltaValue: { fontSize: 18, fontWeight: '900' },
  deltaLabel: { color: C.muted, fontSize: 13, fontWeight: '700' },
}));
