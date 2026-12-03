import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DemoCard } from '../components/DemoCard';
import { ExerciseIcon } from '../components/ExerciseIcon';
import { ExerciseSheet, targetLabel } from '../components/ExerciseSheet';
import { ExerciseTile } from '../components/ExerciseTile';
import { GiftReveal } from '../components/GiftReveal';
import { type Gift, pendingGifts } from '../core/rewards';
import { claimGift, useClaimedGifts } from '../services/gifts';
import { pipLook } from '../services/pip';
import { SessionCard, SessionSheet } from '../components/SessionCard';
import { Mascot } from '../components/Mascot';
import { Caption, FadeSlideIn, GradientCard, PressableScale, ProgressRing, SectionHeader, StatTile } from '../components/ui';
import { GOAL_GROUPS, GROUPS, nextFocus, tipOfDay, weekBalance } from '../core/insights';
import { BADGES, type NextUp, badgeStats, computeStreak, isEarned, recommendNext, weekProgress } from '../core/habits';
import { type PlanState, nextSession } from '../core/plans';
import { ROUTINES, type Routine } from '../core/routines';
import { EXERCISES, type Exercise, exerciseById, kindLabel } from '../core/exercises';
import { type SessionRecord, type WorkoutSettings, displayName, resolveSettings, withExerciseTargets } from '../core/models';
import { useNav } from '../navigation';
import { loadHistory, loadPlan, loadReadArticles, loadScans } from '../services/storage';
import { ArticleFeature, ArticleRow } from '../components/ArticleCard';
import { ARTICLES, articlesFor, featuredArticle } from '../core/articles';
import type { ScanRecord } from '../core/postureScan';
import { levelFor, nextAccessory, pipSays, totalXp } from '../core/xp';
import { C, CATEGORY, type Category, R, S, SHADOW, T, categoryOf, scoreColor, tabular, tintFor, themed } from '../theme';
import { Text, TextInput } from '../components/Text';
import { prefsFromProfile, rankExercises, rankSessions } from '../core/personalize';
import type { Session } from '../core/sessions';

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

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function HomeScreen() {
  const nav = useNav();
  const { profile, settings } = nav;
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [pickedSession, setPickedSession] = useState<Session | null>(null);
  const { width } = useWindowDimensions();
  const prefs = useMemo(() => prefsFromProfile(profile), [profile]);
  const sessions = useMemo(() => rankSessions(prefs), [prefs]);

  const [plan, setPlan] = useState<PlanState | null>(null);
  const [lastScan, setLastScan] = useState<ScanRecord | null>(null);
  const [readIds, setReadIds] = useState<string[]>([]);
  const refresh = useCallback(() => {
    // One batched update instead of several separate re-renders.
    Promise.all([loadHistory(), loadPlan(), loadScans(), loadReadArticles().catch(() => [] as string[])])
      .then(([h, p, scans, readList]) => {
        setHistory(h);
        setPlan(p);
        setLastScan(scans[0] ?? null);
        setReadIds(readList);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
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
    const r = recommendNext(history, profile.goal, Date.now(), prefs.avoid);
    return r.routine ? { ...r, run: { routine: ROUTINES[r.routine] } } : r;
  }, [history, profile.goal, plan, prefs.avoid]);
  const startNext = () =>
    nav.push({ name: 'workout', exerciseId: next.exerciseId, run: next.run ? { ...next.run, index: 0 } : undefined });
  const stats = useMemo(() => badgeStats(history), [history]);
  const earnedCount = BADGES.filter((b) => isEarned(b, stats)).length;
  const todayIdx = (new Date().getDay() + 6) % 7;
  // A weekly re-scan keeps the posture score meaningful.
  const scanDue = !lastScan || Date.now() - new Date(lastScan.date).getTime() > 7 * 864e5;
  const lvl = useMemo(() => levelFor(totalXp(history)), [history]);
  const unlock = nextAccessory(lvl.level);
  // Milestone gifts: shown one at a time, a moment after the screen has settled.
  const claimed = useClaimedGifts();
  const pending = useMemo(() => (loaded ? pendingGifts(lvl.level, stats.bestStreak, claimed) : []), [loaded, lvl.level, stats.bestStreak, claimed]);
  const [gift, setGift] = useState<Gift | null>(null);
  useEffect(() => {
    if (gift || !pending.length) return;
    const t = setTimeout(() => setGift(pending[0]), 700);
    return () => clearTimeout(t);
  }, [pending, gift]);
  const finishGift = async (g: Gift, wear: boolean) => {
    if (wear && g.reward.kind === 'color') nav.updateProfile({ ...profile, avatar: g.reward.value });
    if (wear && g.reward.kind === 'outfit') {
      const cur = pipLook();
      const v = g.reward.value;
      nav.updateProfile({ ...profile, look: { ...cur, ...(v === 'shades' ? { shades: true } : v === 'cape' ? { cape: true } : { head: v === 'crown' ? 'crown' : 'star' }) } });
    }
    setGift(null);
    await claimGift(g.id);
  };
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

  const picks = useMemo(() => rankExercises(prefs).slice(0, 6), [prefs]);
  // People who came for posture or neck pain see their posture tools first.
  const postureFirst = prefs.goals[0] === 'posture' || prefs.goals[0] === 'pain';
  // Learn feed: today's featured read, then a few more (unread and matching your goals first).
  const featured = useMemo(() => featuredArticle(new Date(), prefs.goals), [prefs.goals]);
  const feed = useMemo(() => articlesFor(prefs.goals, readIds, featured.id).slice(0, 6), [prefs.goals, readIds, featured.id]);
  const tip = tipOfDay();
  const balance = useMemo(() => weekBalance(history), [history]);
  const focus = useMemo(
    () => nextFocus(balance, { groups: [...new Set(prefs.goals.flatMap((g) => GOAL_GROUPS[g] ?? []))], avoid: prefs.avoid, level: prefs.level + 1 }),
    [balance, prefs],
  );
  const focusLabel = GROUPS.find((g) => g.id === focus.group)!.label;
  const startSession = (x: Session) => {
    setPickedSession(null);
    nav.push({ name: 'workout', exerciseId: x.steps[0].exerciseId, run: { routine: x, index: 0 } });
  };
  const rows: Exercise[][] = [];
  for (let i = 0; i < picks.length; i += 2) {
    rows.push(picks.slice(i, i + 2));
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

        {postureFirst && (
          <FadeSlideIn delay={0}>
            <GradientCard from={CATEGORY.posture.grad[0]} to={CATEGORY.posture.grad[1]} style={s.postureCard}>
              <Text style={s.nextCaption}>YOUR POSTURE</Text>
              <Text style={s.nextTitle}>How are you sitting right now?</Text>
              <PressableScale onPress={() => nav.push({ name: 'spot' })} style={s.postureMain} accessibilityLabel="10-second posture check">
                <MaterialCommunityIcons name="camera-front-variant" size={24} color={CATEGORY.posture.ink} />
                <View style={{ flex: 1 }}>
                  <Text style={s.postureMainTitle}>10-second check</Text>
                  <Text style={s.postureMainSub}>Quick verdict, then back to work</Text>
                </View>
                <MaterialCommunityIcons name="play-circle" size={30} color={CATEGORY.posture.ink} />
              </PressableScale>
              <View style={s.postureRow}>
                <PressableScale onPress={() => nav.push({ name: 'workout', exerciseId: 'posture', desk: true })} style={s.postureSmall} containerStyle={{ flex: 1 }} accessibilityLabel="Desk mode: watches your posture while you study or work">
                  <MaterialCommunityIcons name="monitor-dashboard" size={22} color="#FFFFFF" />
                  <Text style={s.postureSmallTitle}>Desk mode</Text>
                  <Text style={s.postureSmallSub}>Watch me while I work</Text>
                </PressableScale>
                <PressableScale onPress={() => nav.push({ name: 'scan' })} style={s.postureSmall} containerStyle={{ flex: 1 }} accessibilityLabel={lastScan ? `Posture scan. Last score ${lastScan.score}` : 'Posture scan'}>
                  <MaterialCommunityIcons name="human-handsup" size={22} color="#FFFFFF" />
                  <Text style={s.postureSmallTitle}>{scanDue ? 'Scan due' : 'Posture scan'}</Text>
                  <Text style={s.postureSmallSub}>{lastScan ? `Last score ${lastScan.score}` : 'Score in 20 s'}</Text>
                </PressableScale>
              </View>
            </GradientCard>
          </FadeSlideIn>
        )}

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

        <FadeSlideIn delay={25}>
          <View style={{ gap: S.sm }}>
            <View style={s.sectionTitleRow}>
              <Caption icon="play-box-multiple-outline">Sessions for you</Caption>
              <Text style={s.sectionHint}>{sessions.length} guided</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              snapToInterval={Math.min(232, width * 0.64) + S.md}
              contentContainerStyle={s.carousel}
              style={s.carouselBleed}
            >
              {sessions.map((x) => (
                <SessionCard key={x.id} session={x} width={Math.min(232, width * 0.64)} onPress={() => setPickedSession(x)} />
              ))}
            </ScrollView>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={28}>
          <GradientCard from={C.lemon} to={C.peach} style={s.tipCard}>
            <View style={s.tipHead}>
              <View style={s.tipIcon}>
                <MaterialCommunityIcons name={tip.icon as IconName} size={22} color={C.xpOn} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.tipCaption}>TIP OF THE DAY</Text>
                <Text style={s.tipTitle}>{tip.title}</Text>
              </View>
            </View>
            <Text style={s.tipBody}>{tip.text}</Text>
            <PressableScale onPress={() => setPicked(exerciseById(tip.exerciseId))} style={s.tipTry} accessibilityLabel={`Try ${exerciseById(tip.exerciseId).name}`}>
              <GradientCard from={tintFor(tip.exerciseId).grad[0]} to={tintFor(tip.exerciseId).grad[1]} style={s.tipTryIcon} bubbles={false}>
                <ExerciseIcon id={tip.exerciseId} size={22} color="#FFFFFF" />
              </GradientCard>
              <Text style={s.tipTryText}>Try {exerciseById(tip.exerciseId).name}</Text>
              <MaterialCommunityIcons name="arrow-right" size={18} color={C.text} />
            </PressableScale>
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

        {!postureFirst && (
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

        )}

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

        <FadeSlideIn delay={70}>
          <View style={s.bodyCard}>
            <View style={s.sectionTitleRow}>
              <Caption icon="human">Your body this week</Caption>
              <Text style={s.sectionHint}>sessions per area</Text>
            </View>
            <View style={s.bodyGrid}>
              {GROUPS.map((g) => {
                const n = balance[g.id];
                const color = n >= 2 ? C.good : n === 1 ? C.accent : C.panel3;
                return (
                  <View key={g.id} style={s.bodyItem} accessible accessibilityLabel={`${g.label}: ${n} session${n === 1 ? '' : 's'} this week`}>
                    <ProgressRing progress={Math.min(1, n / 3)} size={46} stroke={5} color={color} track={C.panel2}>
                      <MaterialCommunityIcons name={g.icon as IconName} size={20} color={n ? C.link : C.muted} />
                    </ProgressRing>
                    <Text style={s.bodyLabel} numberOfLines={1}>
                      {g.label}
                    </Text>
                    <Text style={[s.bodyCount, tabular, !n && { color: C.muted }]}>{n}</Text>
                  </View>
                );
              })}
            </View>
            <PressableScale onPress={() => setPicked(exerciseById(focus.exerciseId))} style={s.focusNext} scaleTo={0.97} accessibilityLabel={`Balance your week: try ${exerciseById(focus.exerciseId).name} for your ${focusLabel}`}>
              <GradientCard from={tintFor(focus.exerciseId).grad[0]} to={tintFor(focus.exerciseId).grad[1]} style={s.focusNextIcon} bubbles={false}>
                <ExerciseIcon id={focus.exerciseId} size={26} color="#FFFFFF" />
              </GradientCard>
              <View style={{ flex: 1 }}>
                <Text style={s.focusNextCaption}>BALANCE YOUR WEEK</Text>
                <Text style={s.focusNextText}>
                  Your {focusLabel.toLowerCase()} could use some love. Try {exerciseById(focus.exerciseId).name}.
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={C.muted} />
            </PressableScale>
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
          <View style={s.sectionTitleRow}>
            <Caption icon="heart-outline">Picked for you</Caption>
            <Pressable onPress={() => nav.push({ name: 'library' })} hitSlop={10} accessibilityRole="button" accessibilityLabel={`See all ${EXERCISES.length} exercises`}>
              <Text style={s.seeAll}>See all</Text>
            </Pressable>
          </View>
        </FadeSlideIn>

        <View style={s.grid}>
          {rows.map((pair, idx) => (
            <View key={pair.map((e) => e.id).join('-')} style={s.gridRow}>
              {pair.map((e, j) => (
                <FadeSlideIn key={e.id} delay={Math.min(140 + (idx * 2 + j) * 40, 380)} style={{ flex: 1 }}>
                  <ExerciseTile exercise={e} target={targetLabel(e, settings)} forYou onPress={() => setPicked(e)} />
                </FadeSlideIn>
              ))}
              {pair.length === 1 && <View style={s.tileSpacer} />}
            </View>
          ))}
        </View>

        <PressableScale onPress={() => nav.push({ name: 'library' })} style={s.allBtn} accessibilityLabel={`See all ${EXERCISES.length} exercises and sessions`}>
          <View style={s.allIcons}>
            {EXERCISES.filter((e) => !picks.includes(e)).slice(0, 4).map((e, i) => (
              <GradientCard key={e.id} from={tintFor(e.id).grad[0]} to={tintFor(e.id).grad[1]} style={[s.allIcon, { marginLeft: i ? -10 : 0 }]} bubbles={false}>
                <ExerciseIcon id={e.id} size={20} color="#FFFFFF" />
              </GradientCard>
            ))}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.allTitle}>See all {EXERCISES.length} exercises</Text>
            <Text style={s.allSub}>Search by name or body part · {sessions.length} guided sessions</Text>
          </View>
          <MaterialCommunityIcons name="arrow-right" size={22} color={C.link} />
        </PressableScale>

        <View style={[s.sectionTitleRow, { marginTop: S.md }]}>
          <Caption icon="book-open-page-variant-outline">Read & learn</Caption>
          <Pressable onPress={() => nav.push({ name: 'learn' })} hitSlop={10} accessibilityRole="button" accessibilityLabel={`See all ${ARTICLES.length} articles`}>
            <Text style={s.seeAll}>See all</Text>
          </Pressable>
        </View>
        <ArticleFeature article={featured} read={readIds.includes(featured.id)} onPress={() => nav.push({ name: 'article', id: featured.id })} />
        {feed.map((a) => (
          <ArticleRow key={a.id} article={a} read={readIds.includes(a.id)} onPress={() => nav.push({ name: 'article', id: a.id })} />
        ))}
        <PressableScale onPress={() => nav.push({ name: 'learn' })} style={s.allBtn} accessibilityLabel={`See all ${ARTICLES.length} articles`}>
          <View style={[s.learnIcon]}>
            <MaterialCommunityIcons name="bookshelf" size={24} color={C.link} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.allTitle}>See all {ARTICLES.length} articles</Text>
            <Text style={s.allSub}>Posture, desk life, training, recovery and habits</Text>
          </View>
          <MaterialCommunityIcons name="arrow-right" size={22} color={C.link} />
        </PressableScale>

      </ScrollView>

      <ExerciseSheet
        exercise={picked}
        onClose={() => setPicked(null)}
        onStart={(e) => {
          setPicked(null);
          nav.push({ name: 'workout', exerciseId: e.id });
        }}
      />

      <SessionSheet session={pickedSession} onClose={() => setPickedSession(null)} onStart={startSession} />

      <GiftReveal gift={gift} avatar={profile.avatar} haptics={settings.haptics} onClaim={(g) => finishGift(g, false)} onWear={(g) => finishGift(g, true)} />

    </SafeAreaView>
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
  postureCard: { padding: S.xl, gap: S.md, borderRadius: R.xxl, ...SHADOW.md },
  postureMain: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: '#FFFFFF', borderRadius: R.lg, padding: S.md, minHeight: 64 },
  postureMainTitle: { color: '#10302B', fontSize: 17, fontWeight: '900' },
  postureMainSub: { color: '#3D5B55', fontSize: 13, fontWeight: '600' },
  postureRow: { flexDirection: 'row', gap: S.sm },
  postureSmall: { flex: 1, gap: 2, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: R.lg, padding: S.md, minHeight: 84 },
  postureSmallTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', marginTop: 4 },
  postureSmallSub: { color: 'rgba(255,255,255,0.88)', fontSize: 12, fontWeight: '600' },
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
  tileSpacer: { flex: 1 },
  seeAll: { color: C.link, fontSize: 14, fontWeight: '900' },
  allBtn: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 2, borderColor: C.accentSoft, padding: S.md, ...SHADOW.sm },
  allIcons: { flexDirection: 'row' },
  allIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.panel },
  allTitle: { color: C.text, fontSize: 15.5, fontWeight: '900' },
  allSub: { color: C.muted, fontSize: 12.5, marginTop: 1 },
  learnIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  tipCard: { padding: S.lg, gap: S.sm, borderRadius: R.xxl },
  tipHead: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  tipIcon: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.xp, alignItems: 'center', justifyContent: 'center' },
  tipCaption: { ...T.caption, color: C.lemonInk },
  tipTitle: { color: C.text, fontSize: 17, fontWeight: '900' },
  tipBody: { color: C.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  tipTry: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', backgroundColor: C.panel, borderRadius: R.pill, paddingLeft: 5, paddingRight: 14, paddingVertical: 5, marginTop: 4, ...SHADOW.sm },
  tipTryIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tipTryText: { color: C.text, fontSize: 14, fontWeight: '800' },
  bodyCard: { backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: S.lg, gap: S.md, ...SHADOW.sm },
  bodyGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: S.md },
  bodyItem: { width: '33.33%', alignItems: 'center', gap: 4 },
  bodyLabel: { color: C.text, fontSize: 12, fontWeight: '800' },
  bodyCount: { color: C.link, fontSize: 13, fontWeight: '900', marginTop: -2 },
  focusNext: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel2, borderRadius: R.lg, padding: S.md },
  focusNextIcon: { width: 44, height: 44, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
  focusNextCaption: { ...T.caption, color: C.link },
  focusNextText: { color: C.text, fontSize: 13.5, lineHeight: 19, fontWeight: '700' },
  targets: { backgroundColor: C.panel2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  targetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  targetLabel: { color: C.text, fontSize: 15, fontWeight: '700' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  sheetIcon: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel2, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 6 },
  metaText: { color: C.text, fontSize: 12.5, fontWeight: '800' },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionHint: { color: C.muted, fontSize: 12.5, fontWeight: '800' },
  carouselBleed: { marginHorizontal: -16 },
  carousel: { gap: S.md, paddingHorizontal: 16, paddingVertical: 6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, minHeight: 48, ...SHADOW.sm },
  searchInput: { flex: 1, color: C.text, fontSize: 15, fontWeight: '700', paddingVertical: 10 },
  noResults: { alignItems: 'center', gap: S.sm, paddingVertical: S.xl },
  noResultsText: { color: C.muted, fontSize: 14, textAlign: 'center', lineHeight: 20, maxWidth: 280 },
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
