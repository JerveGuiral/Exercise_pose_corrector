import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExerciseIcon } from '../components/ExerciseIcon';
import { Mascot } from '../components/Mascot';
import { Button, Caption, Card, ConfirmModal, FadeSlideIn, GradientCard } from '../components/ui';
import { exerciseById } from '../core/exercises';
import {
  LEVEL_DOWN_SCORE,
  LEVEL_UP_SCORE,
  PLAN_TEMPLATES,
  type PlanState,
  type PlanTemplate,
  nextSession,
  startPlan,
  templateById,
  totalSessions,
} from '../core/plans';
import { describeStep, estimateMinutes } from '../core/routines';
import { planFor, prefsFromProfile } from '../core/personalize';
import { useNav } from '../navigation';
import { loadPlan, savePlan } from '../services/storage';
import { C, R, S, SHADOW, T, tabular, tintFor, themed } from '../theme';
import { Text } from '../components/Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function PlanScreen() {
  const nav = useNav();
  const [plan, setPlan] = useState<PlanState | null | undefined>(undefined);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [choosing, setChoosing] = useState(false);

  const refresh = useCallback(() => {
    loadPlan().then(setPlan);
  }, []);
  useEffect(refresh, [refresh, nav.route]);

  const begin = async (t: PlanTemplate) => {
    const p = startPlan(t.id);
    await savePlan(p);
    setPlan(p);
    setChoosing(false);
  };

  const end = async () => {
    await savePlan(null);
    setPlan(null);
    setConfirmEnd(false);
  };

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={s.top}>
        <Text style={T.title}>Plan</Text>
        {plan && !choosing && (
          <Pressable onPress={() => setConfirmEnd(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="End or switch plan" style={s.iconBtn}>
            <MaterialCommunityIcons name="swap-horizontal" size={20} color={C.text} />
          </Pressable>
        )}
      </View>

      {plan === undefined ? null : plan && !choosing ? (
        <ActivePlan plan={plan} onNew={() => setChoosing(true)} />
      ) : (
        <ChoosePlan onPick={begin} onCancel={plan ? () => setChoosing(false) : undefined} />
      )}

      <ConfirmModal
        visible={confirmEnd}
        icon="swap-horizontal"
        title="Switch or end this plan?"
        message="Your saved sessions stay in Progress. The plan's levels start fresh."
        onClose={() => setConfirmEnd(false)}
        actions={[
          { label: 'Keep going', variant: 'outline', onPress: () => setConfirmEnd(false) },
          {
            label: 'Switch plan',
            variant: 'primary',
            onPress: () => {
              setConfirmEnd(false);
              setChoosing(true);
            },
          },
          { label: 'End plan', variant: 'danger', onPress: end },
        ]}
      />

    </SafeAreaView>
  );
}

function ChoosePlan({ onPick, onCancel }: { onPick: (t: PlanTemplate) => void; onCancel?: () => void }) {
  const { profile } = useNav();
  const rec = templateById(planFor(prefsFromProfile(profile)));
  const ordered = [rec, ...PLAN_TEMPLATES.filter((t) => t.id !== rec.id)];
  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <FadeSlideIn>
        <View style={s.intro}>
          <Mascot size={64} mood="coaching" theme={profile.avatar} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={T.headline}>Pick a 4-week plan</Text>
            <Text style={s.muted}>3 short sessions a week. I only add reps when your form is clean, so you get stronger without getting sloppy.</Text>
          </View>
        </View>
      </FadeSlideIn>
      {ordered.map((t, i) => (
        <FadeSlideIn key={t.id} delay={60 + i * 50}>
          <Pressable
            onPress={() => onPick(t)}
            accessibilityRole="button"
            accessibilityLabel={`${t.title}${t.id === rec.id ? ', recommended for you' : ''}. ${t.subtitle}`}
            style={({ pressed }) => [s.template, t.id === rec.id && s.templateRec, pressed && { transform: [{ scale: 0.98 }] }]}
          >
            {t.id === rec.id && (
              <View style={s.recBadge}>
                <Text style={s.recText}>RECOMMENDED FOR YOU</Text>
              </View>
            )}
            <View style={s.tHead}>
              <GradientCard from={C.accent} to={C.accentDeep} style={s.tIcon} bubbles={false}>
                <MaterialCommunityIcons name={t.icon as IconName} size={26} color={C.accentInk} />
              </GradientCard>
              <View style={{ flex: 1 }}>
                <Text style={T.headline}>{t.title}</Text>
                <Text style={s.tMeta}>
                  {t.weeks} weeks · {t.perWeek}× a week · ~{estimateMinutes(t.sessions[0].steps.map((x) => ({ exerciseId: x.exerciseId, targetReps: x.base, holdSeconds: x.base })))} min
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={24} color={C.muted} />
            </View>
            <Text style={s.muted}>{t.subtitle}</Text>
            <View style={s.icons}>
              {[...new Set(t.sessions.flatMap((x) => x.steps.map((y) => y.exerciseId)))].map((id) => (
                <GradientCard key={id} from={tintFor(id).grad[0]} to={tintFor(id).grad[1]} style={s.miniIcon} bubbles={false}>
                  <ExerciseIcon id={id} size={22} color="#FFFFFF" />
                </GradientCard>
              ))}
            </View>
          </Pressable>
        </FadeSlideIn>
      ))}
      {onCancel && <Button label="Back to my plan" variant="outline" onPress={onCancel} />}
    </ScrollView>
  );
}

function ActivePlan({ plan, onNew }: { plan: PlanState; onNew: () => void }) {
  const nav = useNav();
  const t = templateById(plan.templateId);
  const total = totalSessions(t);
  const next = nextSession(plan);
  const week = next ? next.week : t.weeks;

  const start = () => {
    if (!next) return;
    nav.push({
      name: 'workout',
      exerciseId: next.steps[0].exerciseId,
      run: { routine: { id: `plan-${plan.templateId}-${next.index}`, title: next.title, why: '', steps: next.steps }, index: 0, plan: true },
    });
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <FadeSlideIn>
        <Card style={{ gap: S.md, ...SHADOW.md }}>
          <View style={s.rowBetween}>
            <View>
              <Caption>{t.title}</Caption>
              <Text style={T.title}>{next ? `Week ${week} of ${t.weeks}` : 'Plan complete!'}</Text>
            </View>
            <Text style={[s.count, tabular]} accessibilityLabel={`${plan.done} of ${total} sessions done`}>
              {plan.done}
              <Text style={s.countOf}>/{total}</Text>
            </Text>
          </View>
          <View style={s.grid} accessible accessibilityLabel={`${plan.done} of ${total} sessions completed`}>
            {Array.from({ length: t.weeks }, (_, w) => (
              <View key={w} style={s.weekCol}>
                <Text style={[s.weekLabel, w + 1 === week && next && { color: C.link }]}>W{w + 1}</Text>
                {Array.from({ length: t.perWeek }, (_, d) => {
                  const idx = w * t.perWeek + d;
                  const done = idx < plan.done;
                  const isNext = idx === plan.done;
                  return (
                    <View key={d} style={[s.cell, done && s.cellDone, isNext && s.cellNext]}>
                      {done && <MaterialCommunityIcons name="check" size={14} color={C.accentInk} />}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </Card>
      </FadeSlideIn>

      {next ? (
        <FadeSlideIn delay={60}>
          <View style={s.next}>
            <Text style={s.nextCaption}>
              NEXT SESSION · DAY {next.dayInWeek} · ~{estimateMinutes(next.steps)} MIN
            </Text>
            <Text style={s.nextTitle}>{next.title}</Text>
            <View style={{ gap: S.sm }}>
              {next.steps.map((st, i) => {
                const lvl = plan.levels[st.exerciseId] ?? 0;
                return (
                  <View key={i} style={s.step}>
                    <View style={s.stepIcon}>
                      <ExerciseIcon id={st.exerciseId} size={22} color={C.accentInk} />
                    </View>
                    <Text style={s.stepName}>{exerciseById(st.exerciseId).name}</Text>
                    <Text style={[s.stepTarget, tabular]}>{describeStep(st)}</Text>
                    {lvl > 0 && (
                      <View style={s.lvl}>
                        <Text style={s.lvlText}>Lv {lvl + 1}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
            <Pressable
              onPress={start}
              accessibilityRole="button"
              accessibilityLabel={`Start ${next.title}`}
              style={({ pressed }) => [s.startBtn, pressed && { transform: [{ scale: 0.97 }] }]}
            >
              <MaterialCommunityIcons name="play" size={22} color={C.link} />
              <Text style={s.startText}>Start session</Text>
            </Pressable>
          </View>
        </FadeSlideIn>
      ) : (
        <FadeSlideIn delay={60}>
          <Card style={{ alignItems: 'center', gap: S.md, padding: S.xxl }}>
            <Mascot size={90} mood="proud" theme={nav.profile.avatar} />
            <Text style={[T.title, { textAlign: 'center' }]}>You finished {t.title}!</Text>
            <Text style={[s.muted, { textAlign: 'center' }]}>12 sessions in 4 weeks. That's a real habit. Ready for the next challenge?</Text>
            <Button label="Start a new plan" icon="plus" onPress={onNew} style={{ alignSelf: 'stretch' }} />
          </Card>
        </FadeSlideIn>
      )}

      <FadeSlideIn delay={120}>
        <Card style={{ gap: S.sm }}>
          <Caption icon="tune-variant">How your plan adapts</Caption>
          <Rule icon="arrow-up-bold-circle-outline" color={C.good} text={`Two sessions in a row scoring ${LEVEL_UP_SCORE}+ → more reps or a longer hold.`} />
          <Rule icon="arrow-down-bold-circle-outline" color={C.warn} text={`Form under ${LEVEL_DOWN_SCORE} → I ease off so you can rebuild good form.`} />
          <Rule icon="snowflake" color={C.sky} text="Missed a day? Your streak freeze covers one missed day a week." />
        </Card>
      </FadeSlideIn>
    </ScrollView>
  );
}

function Rule({ icon, color, text }: { icon: IconName; color: string; text: string }) {
  return (
    <View style={s.rule}>
      <MaterialCommunityIcons name={icon} size={20} color={color} />
      <Text style={s.ruleText}>{text}</Text>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.lg, paddingVertical: S.md, minHeight: 64 },
  iconBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
  content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.md },
  muted: { color: C.muted, fontSize: 14, lineHeight: 20 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.xs },
  template: { backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: S.lg, gap: S.sm, ...SHADOW.sm },
  templateRec: { borderWidth: 2, borderColor: C.accent, ...SHADOW.md },
  recBadge: { alignSelf: 'flex-start', backgroundColor: C.accent, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 3 },
  recText: { color: C.accentInk, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  tHead: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  tIcon: { width: 50, height: 50, borderRadius: R.lg, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  tMeta: { color: C.muted, fontSize: 12, fontWeight: '700', marginTop: 2 },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  miniIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { color: C.link, fontSize: 30, fontWeight: '900' },
  countOf: { color: C.muted, fontSize: 16 },
  grid: { flexDirection: 'row', justifyContent: 'space-between' },
  weekCol: { alignItems: 'center', gap: 6 },
  weekLabel: { color: C.muted, fontSize: 12, fontWeight: '800' },
  cell: { width: 30, height: 30, borderRadius: 9, backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  cellDone: { backgroundColor: C.accent, borderColor: C.accent },
  cellNext: { borderWidth: 2, borderColor: C.accent, backgroundColor: C.accentSoft },
  next: { backgroundColor: C.accent, borderRadius: R.xxl, padding: S.xl, gap: S.md, ...SHADOW.accent },
  nextCaption: { ...T.caption, color: 'rgba(255,255,255,0.85)' },
  nextTitle: { color: C.accentInk, fontSize: 24, fontWeight: '900', marginTop: -6 },
  step: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  stepIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  stepName: { flex: 1, color: C.accentInk, fontSize: 16, fontWeight: '800' },
  stepTarget: { color: C.accentInk, fontSize: 15, fontWeight: '700' },
  lvl: { backgroundColor: C.panel, borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 2 },
  lvlText: { color: C.link, fontSize: 11, fontWeight: '900' },
  startBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.panel, borderRadius: R.lg, minHeight: 52 },
  startText: { color: C.link, fontSize: 17, fontWeight: '900' },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  ruleText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 20 },
}));
