import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '../components/BottomNav';
import { DemoCard } from '../components/DemoCard';
import { ExerciseIcon } from '../components/ExerciseIcon';
import { Mascot } from '../components/Mascot';
import { Button, Caption, Chip, FadeSlideIn, GradientCard, ProgressRing, SectionHeader, Sheet, StatTile, Stepper } from '../components/ui';
import { BADGES, type NextUp, badgeStats, computeStreak, isEarned, recommendNext, weekProgress } from '../core/habits';
import { type PlanState, nextSession } from '../core/plans';
import { ROUTINES, type Routine } from '../core/routines';
import { EXERCISES, type Exercise, type ExerciseKind, exerciseById, kindLabel } from '../core/exercises';
import { type SessionRecord, type WorkoutSettings, displayName, resolveSettings, withExerciseTargets } from '../core/models';
import { useNav } from '../navigation';
import { loadHistory, loadPlan, loadScans } from '../services/storage';
import type { ScanRecord } from '../core/postureScan';
import { levelFor, nextAccessory, pipSays, totalXp } from '../core/xp';
import { C, CATEGORY, type Category, R, S, SHADOW, T, categoryOf, scoreColor, tabular, tintFor, themed } from '../theme';
import { Text } from '../components/Text';

const WEEK_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function daysAgo(iso: string): string {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h >= 22 || h < 4) return 'Good night';
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

type Filter = 'all' | Category;
type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const FILTERS: ReadonlyArray<{ id: Filter; label: string; icon: IconName }> = [
  { id: 'all', label: 'All', icon: 'view-grid-outline' },
  { id: 'strength', label: CATEGORY.strength.label, icon: CATEGORY.strength.icon as IconName },
  { id: 'posture', label: CATEGORY.posture.label, icon: CATEGORY.posture.icon as IconName },
  { id: 'core', label: CATEGORY.core.label, icon: CATEGORY.core.icon as IconName },
  { id: 'cardio', label: CATEGORY.cardio.label, icon: CATEGORY.cardio.icon as IconName },
];

/** Small icon for how an exercise is measured: reps, a timed hold, or a live check. */
const KIND_ICON: Record<ExerciseKind, IconName> = { reps: 'repeat', hold: 'timer-outline', monitor: 'eye-outline' };

/** "3 × 10 reps", "3 × 30 s" or "15 min" for this exercise's current targets. */
function targetLabel(e: Exercise, all: WorkoutSettings): string {
  const t = resolveSettings(all, e.id);
  if (e.kind === 'reps') return `${t.sets} × ${t.targetReps} reps`;
  if (e.kind === 'hold') return `${t.sets} × ${t.holdSeconds} s`;
  return `${t.monitorMinutes} min`;
}

export function HomeScreen() {
  const nav = useNav();
  const { profile, settings } = nav;
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const [plan, setPlan] = useState<PlanState | null>(null);
  const [lastScan, setLastScan] = useState<ScanRecord | null>(null);
  const refresh = useCallback(() => {
    loadHistory().then(setHistory);
    loadPlan().then(setPlan);
    loadScans().then((l) => setLastScan(l[0] ?? null));
  }, []);
  useEffect(refresh, [refresh, nav.route]);

  const streak = useMemo(() => computeStreak(history), [history]);
  const week = useMemo(() => weekProgress(history, profile.weeklyGoal), [history, profile.weeklyGoal]);
  // A plan session comes first on days you haven't trained; otherwise the habit recommendation.
  const next = useMemo((): NextUp & { run?: { routine: Routine; plan?: boolean } } => {
    const ps = plan ? nextSession(plan) : null;
    if (ps && !computeStreak(history).todayDone) {
      return {
        exerciseId: ps.steps[0].exerciseId,
        title: ps.title,
        reason: `Week ${ps.week}, day ${ps.dayInWeek} of your plan · ${ps.steps.length} exercises`,
        run: { routine: { id: `plan-${plan!.templateId}-${ps.index}`, title: ps.title, why: '', steps: ps.steps }, plan: true },
      };
    }
    const r = recommendNext(history, profile.goal);
    return r.routine ? { ...r, run: { routine: ROUTINES[r.routine] } } : r;
  }, [history, profile.goal, plan]);
  const startNext = () =>
    nav.push({ name: 'workout', exerciseId: next.exerciseId, run: next.run ? { ...next.run, index: 0 } : undefined });
  const stats = useMemo(() => badgeStats(history), [history]);
  const earnedCount = BADGES.filter((b) => isEarned(b, stats)).length;
  const todayIdx = (new Date().getDay() + 6) % 7;
  // A weekly re-scan keeps the posture score meaningful.
  const scanDue = !lastScan || Date.now() - new Date(lastScan.date).getTime() > 7 * 864e5;
  const lvl = useMemo(() => levelFor(totalXp(history)), [history]);
  const unlock = nextAccessory(lvl.level);
  const talk = pipSays({
    sessions: history.length,
    streak: streak.days,
    todayDone: streak.todayDone,
    weekDone: week.done,
    weekGoal: week.goal,
    name: profile.name.trim().split(/\s+/)[0] ?? '',
    hour: new Date().getHours(),
  });
  const totalReps = history.filter((r) => exerciseById(r.exerciseId).kind === 'reps').reduce((a, r) => a + r.amount, 0);
  const recentScores = history.slice(0, 10).map((r) => r.score).filter((x): x is number => x != null);
  const avg = recentScores.length ? Math.round(recentScores.reduce((a, b) => a + b, 0) / recentScores.length) : null;

  const visibleExercises = filter === 'all' ? EXERCISES : EXERCISES.filter((e) => categoryOf(e.id) === filter);
  const rows: Exercise[][] = [];
  for (let i = 0; i < visibleExercises.length; i += 2) {
    rows.push(visibleExercises.slice(i, i + 2));
  }

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            <Text style={s.hello}>{greeting()},</Text>
            <Text style={s.brand} numberOfLines={1}>
              {displayName(profile)}
            </Text>
          </View>
          <Pressable
            onPress={() => nav.switchTab('history')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${streak.days} day streak${streak.todayDone ? ', done today' : ''}. Open progress`}
            style={({ pressed }) => [s.streakPill, streak.days > 0 && s.streakPillOn, pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]}
          >
            <MaterialCommunityIcons name="fire" size={20} color={streak.days > 0 ? C.coral : C.muted} />
            <Text style={[s.streakNum, tabular, streak.days > 0 && { color: C.coral }]}>{streak.days}</Text>
          </Pressable>
        </View>
        <FadeSlideIn delay={0}>
          <Pressable
            onPress={() => nav.switchTab('profile')}
            accessibilityRole="button"
            accessibilityLabel={`Pip says: ${talk.text}. Level ${lvl.level}, ${lvl.into} of ${lvl.need} XP.`}
            style={({ pressed }) => [{ borderRadius: R.xxl }, SHADOW.sm, pressed && { transform: [{ scale: 0.985 }] }]}
          >
            <GradientCard from={C.pipFrom} to={C.pipTo} style={s.pipCard}>
            <Mascot size={104} mood={talk.mood} theme={profile.avatar} />
            <View style={{ flex: 1, gap: 8 }}>
              <View style={s.bubble}>
                <View style={s.bubbleTail} />
                <Text style={s.bubbleText}>{talk.text}</Text>
              </View>
              <View style={s.lvlRow}>
                <View style={s.lvlPill}>
                  <MaterialCommunityIcons name="star-four-points" size={12} color={C.xpOn} />
                  <Text style={s.lvlText}>Lv {lvl.level}</Text>
                </View>
                <Text style={[s.xpText, tabular]}>
                  {lvl.into}/{lvl.need} XP
                </Text>
              </View>
              <View style={s.xpBar}>
                <View style={[s.xpFill, { width: `${Math.max(4, Math.round(lvl.progress * 100))}%` }]} />
              </View>
              {unlock && (
                <View style={s.unlockRow}>
                  <MaterialCommunityIcons name="gift-outline" size={15} color={C.lilacInk} />
                  <Text style={s.unlock}>
                    {unlock.name} unlocks at Lv {unlock.level}
                  </Text>
                </View>
              )}
            </View>
            </GradientCard>
          </Pressable>
        </FadeSlideIn>

        <FadeSlideIn delay={20}>
          <GradientCard from={C.accentDeep} to="#7357F5" style={s.nextCard}>
            <View style={s.nextHead}>
              <View style={s.nextIcon}>
                <ExerciseIcon id={next.exerciseId} size={30} color={C.accentInk} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.nextCaption}>{next.run?.plan ? 'TODAY’S PLAN' : next.run ? 'QUICK FIX' : streak.todayDone ? 'BONUS ROUND' : 'NEXT UP'}</Text>
                <Text style={s.nextTitle}>{next.title}</Text>
              </View>
            </View>
            <Text style={s.nextReason}>{next.reason}</Text>
            <Pressable
              onPress={startNext}
              accessibilityRole="button"
              accessibilityLabel={`Start ${next.title}`}
              style={({ pressed }) => [s.nextBtn, pressed && { transform: [{ scale: 0.97 }], opacity: 0.92 }]}
            >
              <MaterialCommunityIcons name="play" size={22} color={C.link} />
              <Text style={s.nextBtnText}>Start now</Text>
            </Pressable>
          </GradientCard>
        </FadeSlideIn>

        <FadeSlideIn delay={30}>
          <Pressable
            onPress={() => nav.push({ name: 'focus' })}
            accessibilityRole="button"
            accessibilityLabel="Focus timer with posture breaks"
            style={({ pressed }) => [s.focusRow, pressed && { opacity: 0.85 }]}
          >
            <View style={s.focusIcon}>
              <MaterialCommunityIcons name="timer-sand" size={22} color={C.link} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.focusTitle}>Studying or working?</Text>
              <Text style={s.focusSub}>Focus timer with 2-minute posture breaks</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={C.muted} />
          </Pressable>
        </FadeSlideIn>

        <FadeSlideIn delay={40}>
          <Pressable
            onPress={() => nav.push({ name: 'scan' })}
            accessibilityRole="button"
            accessibilityLabel={lastScan ? `Posture scan. Last score ${lastScan.score}` : 'Posture scan. Get your posture score in 20 seconds'}
            style={({ pressed }) => [s.focusRow, pressed && { opacity: 0.85 }]}
          >
            <View style={[s.focusIcon, { backgroundColor: C.mint }]}>
              <MaterialCommunityIcons name="human-handsup" size={22} color={C.mintInk} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.focusTitle}>{scanDue ? 'Time for your posture scan' : 'Posture Scan'}</Text>
              <Text style={s.focusSub}>{lastScan ? `Last score ${lastScan.score} · ${daysAgo(lastScan.date)}` : 'Your posture score in 20 seconds'}</Text>
            </View>
            {lastScan ? (
              <Text style={[s.scanScore, tabular, { color: scoreColor(lastScan.score) }]}>{lastScan.score}</Text>
            ) : (
              <MaterialCommunityIcons name="chevron-right" size={22} color={C.muted} />
            )}
          </Pressable>
        </FadeSlideIn>

        <FadeSlideIn delay={50}>
          <View style={s.weekCard}>
            <ProgressRing
              progress={week.goal ? week.done / week.goal : 0}
              size={78}
              stroke={8}
              color={week.done >= week.goal ? C.good : C.accent}
              accessibilityLabel={`${week.done} of ${week.goal} active days this week`}
            >
              <Text style={[s.ringNum, tabular]}>
                {week.done}
                <Text style={s.ringOf}>/{week.goal}</Text>
              </Text>
            </ProgressRing>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={s.iconTitle}>
                <MaterialCommunityIcons name={week.done >= week.goal ? 'party-popper' : 'calendar-check'} size={20} color={C.link} />
                <Text style={T.headline}>{week.done >= week.goal ? 'Weekly goal hit!' : 'This week'}</Text>
              </View>
              <View style={s.weekDots}>
                {week.days.map((on, i) => (
                  <View key={i} style={{ alignItems: 'center', gap: 3 }}>
                    <View style={[s.weekDot, on && s.weekDotOn, i === todayIdx && !on && s.weekDotToday]}>
                      {on && <MaterialCommunityIcons name="check" size={13} color={C.accentInk} />}
                    </View>
                    <Text style={[s.weekLetter, i === todayIdx && { color: C.text }]}>{WEEK_LETTERS[i]}</Text>
                  </View>
                ))}
              </View>
              <Text style={s.freeze}>
                <MaterialCommunityIcons name="snowflake" size={12} color={C.sky} />{' '}
                {streak.freezeAvailable ? 'Streak freeze ready: miss 1 day this week without losing it' : 'Streak freeze used this week'}
              </Text>
            </View>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={80}>
          <View style={{ gap: S.sm }}>
            <SectionHeader title={`Badges · ${earnedCount}/${BADGES.length}`} icon="medal-outline" iconColor={C.lemonInk} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm, paddingRight: S.lg }}>
              {BADGES.map((b) => {
                const p = b.progress(stats);
                const got = p >= 1;
                return (
                  <View
                    key={b.id}
                    style={[s.badge, got && s.badgeOn]}
                    accessible
                    accessibilityLabel={`${b.title}: ${b.description}. ${got ? 'Earned' : `${Math.round(p * 100)} percent`}`}
                  >
                    <ProgressRing progress={p} size={52} stroke={4} color={got ? C.accent : C.panel3} track={C.panel2}>
                      <MaterialCommunityIcons
                        name={b.icon as React.ComponentProps<typeof MaterialCommunityIcons>['name']}
                        size={24}
                        color={got ? C.accent : C.muted}
                      />
                    </ProgressRing>
                    <Text style={[s.badgeTitle, !got && { color: C.muted }]} numberOfLines={2}>
                      {b.title}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={110}>
          <View style={s.statRow}>
            <StatTile label="Streak" icon="fire" value={`${stats.bestStreak}d`} />
            <StatTile label="Reps" icon="arm-flex-outline" value={String(totalReps)} />
            <StatTile label="Form" icon="shield-check-outline" value={avg == null ? '–' : String(avg)} color={scoreColor(avg)} />
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={110}>
          <View style={s.sectionHeader}>
            <Caption icon="dumbbell">All exercises</Caption>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
              {FILTERS.map((f) => (
                <Chip
                  key={f.id}
                  label={f.label}
                  icon={f.icon}
                  selected={filter === f.id}
                  onPress={() => setFilter(f.id)}
                  accessibilityLabel={f.id === 'all' ? 'Show all exercises' : `Show ${f.label.toLowerCase()} exercises`}
                />
              ))}
            </ScrollView>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={160}>
          <View style={s.grid}>
            {rows.map((pair, idx) => (
              <View key={idx} style={s.gridRow}>
                {pair.map((e) => (
                  <Pressable
                    key={e.id}
                    onPress={() => setPicked(e)}
                    style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.96 }], backgroundColor: tintFor(e.id).bg }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${e.name}, ${tintFor(e.id).label}, ${targetLabel(e, settings)}`}
                  >
                    <View style={s.tileTop}>
                      <View style={[s.tileIcon, { backgroundColor: tintFor(e.id).solid }]}>
                        <ExerciseIcon id={e.id} size={32} color={C.accentInk} />
                      </View>
                      <View style={[s.kindBadge, { backgroundColor: tintFor(e.id).bg }]}>
                        <MaterialCommunityIcons name={tintFor(e.id).icon as IconName} size={12} color={tintFor(e.id).ink} />
                        <Text style={[s.kindText, { color: tintFor(e.id).ink }]}>{tintFor(e.id).label}</Text>
                      </View>
                    </View>
                    <View style={{ gap: 3 }}>
                      <Text style={s.tileTitle} numberOfLines={1}>
                        {e.name}
                      </Text>
                      <View style={s.tileSubRow}>
                        <MaterialCommunityIcons name={KIND_ICON[e.kind]} size={14} color={C.muted} />
                        <Text style={s.tileSub} numberOfLines={1}>
                          {targetLabel(e, settings)}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                ))}
                {pair.length === 1 && <View style={s.tileSpacer} />}
              </View>
            ))}
          </View>
        </FadeSlideIn>
      </ScrollView>

      <ExerciseSheet
        exercise={picked}
        onClose={() => setPicked(null)}
        onStart={(e) => {
          setPicked(null);
          nav.push({ name: 'workout', exerciseId: e.id });
        }}
      />

      <BottomNav active="home" />
    </SafeAreaView>
  );
}

function ExerciseSheet({ exercise: e, onClose, onStart }: { exercise: Exercise | null; onClose: () => void; onStart: (e: Exercise) => void }) {
  const { settings, updateSettings } = useNav();
  if (!e) return null;
  const t = resolveSettings(settings, e.id);
  const setTarget = (patch: Parameters<typeof withExerciseTargets>[2]) => updateSettings(withExerciseTargets(settings, e.id, patch));
  return (
    <Sheet visible onClose={onClose}>
        <View style={s.sheetHead}>
          <View style={[s.sheetIcon, { backgroundColor: tintFor(e.id).solid }]}>
            <ExerciseIcon id={e.id} size={34} color={C.accentInk} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.sheetTitle}>{e.name}</Text>
            <View style={[s.goalBadge, { backgroundColor: tintFor(e.id).bg }]}>
              <MaterialCommunityIcons name={tintFor(e.id).icon as IconName} size={13} color={tintFor(e.id).ink} />
              <Text style={[s.goalBadgeTxt, { color: tintFor(e.id).ink }]}>
                {tintFor(e.id).label} · {kindLabel(e.kind)} · {targetLabel(e, settings)}
              </Text>
            </View>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={s.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={20} color={C.muted} />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
          <View style={{ gap: 8 }}>
            <Caption icon="play-circle-outline">How to do it</Caption>
            <DemoCard exerciseId={e.id} height={180} />
          </View>
          {e.kind !== 'monitor' && (
            <View style={s.targets}>
              <View style={s.targetRow}>
                <Text style={s.targetLabel}>{e.kind === 'reps' ? 'Reps per set' : 'Hold (sec)'}</Text>
                {e.kind === 'reps' ? (
                  <Stepper label={`${e.name} reps per set`} value={t.targetReps} min={1} max={100} onChange={(v) => setTarget({ targetReps: v })} />
                ) : (
                  <Stepper label={`${e.name} hold seconds`} value={t.holdSeconds} min={5} max={600} step={5} onChange={(v) => setTarget({ holdSeconds: v })} />
                )}
              </View>
              <View style={s.targetRow}>
                <Text style={s.targetLabel}>Sets</Text>
                <Stepper label={`${e.name} sets`} value={t.sets} min={1} max={10} onChange={(v) => setTarget({ sets: v })} />
              </View>
            </View>
          )}
          <View style={s.tip}>
            <MaterialCommunityIcons name="camera-outline" size={20} color={C.link} style={{ marginTop: 1 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Caption color={C.link}>Camera setup</Caption>
              <Text style={s.tipText}>{e.cameraTip}</Text>
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <Caption icon="lightbulb-on-outline">Key form cues</Caption>
            {e.cues.slice(0, 3).map((c) => (
              <View key={c} style={s.cue}>
                <MaterialCommunityIcons name="check-circle-outline" size={17} color={C.good} style={{ marginTop: 2 }} />
                <Text style={s.cueText}>{c}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
        <View style={s.sheetActions}>
          <Button label="Cancel" variant="outline" onPress={onClose} style={{ flex: 1 }} />
          <Button label="Open camera" icon="play" onPress={() => onStart(e)} style={{ flex: 1.6 }} />
        </View>
    </Sheet>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, paddingBottom: 4 },
  hello: { color: C.muted, fontSize: 14, fontWeight: '700' },
  pipCard: { flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: S.md, paddingHorizontal: S.md },
  unlockRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  iconTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bubble: { backgroundColor: C.panel, borderRadius: R.lg, paddingHorizontal: 12, paddingVertical: 9, ...SHADOW.sm },
  bubbleTail: { position: 'absolute', left: -6, top: 16, width: 14, height: 14, backgroundColor: C.panel, transform: [{ rotate: '45deg' }], borderRadius: 3 },
  bubbleText: { color: C.text, fontSize: 14, lineHeight: 19, fontWeight: '700' },
  lvlRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lvlPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.xp, borderRadius: R.pill, paddingHorizontal: 9, paddingVertical: 3 },
  lvlText: { color: C.xpOn, fontSize: 12, fontWeight: '900' },
  xpText: { color: C.lilacInk, fontSize: 13, fontWeight: '800' },
  xpBar: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.75)', overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 5, backgroundColor: C.xp },
  unlock: { color: C.lilacInk, fontSize: 12, fontWeight: '700' },
  brand: { color: C.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  streakPill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, borderRadius: R.pill, paddingHorizontal: 14, ...SHADOW.sm },
  streakPillOn: { backgroundColor: C.coralSoft, borderColor: C.coral },
  streakNum: { color: C.muted, fontSize: 18, fontWeight: '900' },
  nextCard: { padding: S.xl, gap: S.md },
  nextHead: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  nextIcon: { width: 56, height: 56, borderRadius: R.lg, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  nextCaption: { ...T.caption, color: 'rgba(255,255,255,0.85)' },
  nextTitle: { color: C.accentInk, fontSize: 22, fontWeight: '900' },
  nextReason: { color: 'rgba(255,255,255,0.92)', fontSize: 15, lineHeight: 21 },
  nextBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.panel, borderRadius: R.lg, minHeight: 52 },
  nextBtnText: { color: C.link, fontSize: 17, fontWeight: '900' },
  scanScore: { fontSize: 22, fontWeight: '900' },
  focusRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: S.md, minHeight: 64, ...SHADOW.sm },
  focusIcon: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  focusTitle: { color: C.text, fontSize: 15, fontWeight: '800' },
  focusSub: { color: C.muted, fontSize: 13, marginTop: 1 },
  weekCard: { flexDirection: 'row', alignItems: 'center', gap: S.lg, backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: S.lg, ...SHADOW.sm },
  ringNum: { color: C.text, fontSize: 24, fontWeight: '900' },
  ringOf: { color: C.muted, fontSize: 14, fontWeight: '800' },
  weekDots: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  weekDotOn: { backgroundColor: C.accent },
  weekDotToday: { borderWidth: 2, borderColor: C.accent },
  weekLetter: { color: C.muted, fontSize: 11, fontWeight: '700' },
  freeze: { color: C.muted, fontSize: 12, lineHeight: 16 },
  badge: { width: 88, alignItems: 'center', gap: 6, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, paddingVertical: S.md, paddingHorizontal: 6 },
  badgeOn: { borderColor: C.accent, backgroundColor: C.accentSoft },
  badgeTitle: { color: C.text, fontSize: 12, lineHeight: 15, fontWeight: '800', textAlign: 'center', minHeight: 30 },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  statRow: { flexDirection: 'row', gap: 10 },
  sectionHeader: { gap: 10 },
  filterRow: { flexDirection: 'row', gap: 8, paddingRight: 16 },
  grid: { gap: 12 },
  gridRow: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    minHeight: 138,
    backgroundColor: C.panel,
    borderRadius: R.xl,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    justifyContent: 'space-between',
    gap: 12,
    overflow: 'hidden',
    ...SHADOW.sm,
  },
  tileSpacer: { flex: 1 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileIcon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tileSubRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kindBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 4 },
  kindText: { fontSize: 11, fontWeight: '800' },
  tileTitle: { color: C.text, fontSize: 16, fontWeight: '800' },
  tileSub: { color: C.muted, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  targets: { backgroundColor: C.panel2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  targetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  targetLabel: { color: C.text, fontSize: 15, fontWeight: '700' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  sheetIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { color: C.text, fontSize: 21, fontWeight: '900' },
  goalBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: R.pill, paddingHorizontal: 9, paddingVertical: 4 },
  goalBadgeTxt: { fontSize: 12, fontWeight: '800' },
  closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  tip: { flexDirection: 'row', gap: 10, backgroundColor: C.accentSoft, borderRadius: 14, padding: 13 },
  tipText: { color: C.text, lineHeight: 20, fontSize: 13 },
  cue: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  cueText: { flex: 1, color: C.text, lineHeight: 21, fontSize: 14 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
}));
