import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission } from 'react-native-vision-camera';

import { AvatarPicker, OptionCard, TileChoice } from '../components/Choice';
import { Confetti } from '../components/Confetti';
import { DemoCard } from '../components/DemoCard';
import { ExerciseIcon } from '../components/ExerciseIcon';
import { Sparkle } from '../components/ExerciseTile';
import { Mascot } from '../components/Mascot';
import { Button, FadeSlideIn, GradientCard, PopIn, ProgressRing } from '../components/ui';
import { exerciseById } from '../core/exercises';
import type { AvatarStyle } from '../core/models';
import {
  AVOID_OPTIONS,
  DEFAULT_PREFS,
  GOAL_OPTIONS,
  LEVEL_OPTIONS,
  MINUTE_OPTIONS,
  type Prefs,
  SITTING_OPTIONS,
  forYouIds,
  planFor,
  prefsFromProfile,
  planSetsFor,
  profileGoal,
  reasons,
  targetsFor,
} from '../core/personalize';
import { nextSession, startPlan, templateById } from '../core/plans';
import { estimateMinutes } from '../core/routines';
import { KeyboardSafe } from '../components/KeyboardSafe';
import { useNav } from '../navigation';
import { requestPermission as requestNotifications } from '../services/reminders';
import { saveOnboarded, savePlan } from '../services/storage';
import { C, R, S, SHADOW, T, prefersReducedMotion, tabular, themed, tintFor } from '../theme';
import { AnimatedText, Text, TextInput } from '../components/Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
type Step = 'intro' | 'tour' | 'goals' | 'sitting' | 'level' | 'time' | 'avoid' | 'name' | 'camera' | 'remind' | 'building' | 'ready';

const ORDER: Step[] = ['intro', 'tour', 'goals', 'sitting', 'level', 'time', 'avoid', 'name', 'camera', 'remind', 'building', 'ready'];
/** Steps that show the progress bar. */
const QUIZ: Step[] = ['goals', 'sitting', 'level', 'time', 'avoid', 'name', 'camera', 'remind'];
const DAYS = [2, 3, 4, 5, 6];

const PIP_SAYS: Partial<Record<Step, string>> = {
  goals: 'What would you like help with? Pick up to 3.',
  sitting: 'How long do you usually sit each day?',
  level: 'How active are you right now? No judging!',
  time: 'How much time can you give me?',
  avoid: 'Anything I should go easy on?',
  name: 'Last bit: what should I call you, and which Pip do you like?',
};

/**
 * First-run welcome: animated intro, a short tour, then a quiz that builds a personal plan.
 * `returning` = someone who used the app before the quiz existed (or is redoing it): they can skip,
 * and steps they've already done (camera permission, reminders) are left out.
 */
export function OnboardingScreen({ returning = false }: { returning?: boolean }) {
  const nav = useNav();
  const { profile, updateProfile, settings, updateSettings, reminders, updateReminders } = nav;
  const cam = useCameraPermission();
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState(1);
  const [prefs, setPrefs] = useState<Prefs>(profile.prefs ?? DEFAULT_PREFS);
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState<AvatarStyle>(profile.avatar);
  const [remind, setRemind] = useState<'on' | 'off' | null>(null);
  const [steps] = useState<Step[]>(() => ORDER.filter((st) => !(returning && (st === 'remind' || (st === 'camera' && cam.hasPermission)))));
  const quizSteps = QUIZ.filter((st) => steps.includes(st));
  const step = steps[idx];

  const go = (d: 1 | -1) => {
    setDir(d);
    setIdx((i) => Math.max(0, Math.min(steps.length - 1, i + d)));
  };
  const next = () => go(1);
  const back = () => go(-1);

  // Hardware back steps back through the quiz instead of closing the app.
  useEffect(() => {
    nav.setBackGuard(() => {
      if (idx > 0 && step !== 'building' && step !== 'ready') {
        back();
        return true;
      }
      return false;
    });
    return () => nav.setBackGuard(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, step]);

  const set = (patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch }));
  const toggleGoal = (g: Prefs['goals'][number]) =>
    setPrefs((p) => {
      if (p.goals.includes(g)) return { ...p, goals: p.goals.filter((x) => x !== g) };
      return { ...p, goals: [...p.goals, g].slice(-3) };
    });
  const toggleAvoid = (a: Prefs['avoid'][number]) =>
    setPrefs((p) => ({ ...p, avoid: p.avoid.includes(a) ? p.avoid.filter((x) => x !== a) : [...p.avoid, a] }));

  const postureFocus = prefs.goals.includes('posture') || prefs.goals.includes('pain') || prefs.sitting === 'high';

  /** Saves everything the quiz decided: profile, starting targets and the 4-week plan. */
  const apply = async () => {
    updateProfile({ ...profile, name: name.trim(), avatar, goal: profileGoal(prefs), weeklyGoal: prefs.days, prefs });
    updateSettings({ ...settings, ...targetsFor(prefs) });
    await savePlan(startPlan(planFor(prefs), new Date(), planSetsFor(prefs))).catch(() => {});
  };

  const finish = async (mode: 'session' | 'spot' | 'explore') => {
    await saveOnboarded();
    const plan = startPlan(planFor(prefs), new Date(), planSetsFor(prefs));
    const ps = nextSession(plan)!;
    if (mode === 'spot') {
      nav.reset([{ name: 'home' }, { name: 'spot' }]);
      return;
    }
    nav.reset(
      mode === 'session'
        ? [
            { name: 'home' },
            {
              name: 'workout',
              exerciseId: ps.steps[0].exerciseId,
              run: { routine: { id: `plan-${plan.templateId}-0`, title: ps.title, why: '', steps: ps.steps }, index: 0, plan: true },
            },
          ]
        : [{ name: 'home' }],
    );
  };

  const enableReminders = async () => {
    const ok = await requestNotifications().catch(() => false);
    setRemind(ok ? 'on' : 'off');
    if (ok) updateReminders({ ...reminders, posture: postureFocus, daily: !postureFocus || prefs.goals.length > 1, streakSaver: true });
    next();
  };

  const quizAt = quizSteps.indexOf(step);

  /** Returning users can keep their current setup (their old goal becomes quiz answers). */
  const skip = () => {
    updateProfile({ ...profile, prefs: prefsFromProfile(profile) });
    nav.reset([{ name: 'home' }]);
  };

  if (step === 'intro') return <Intro avatar={avatar} onNext={next} onSkip={returning ? skip : undefined} returning={returning} />;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom', 'left', 'right']}>
      {quizAt >= 0 && <QuizHeader progress={(quizAt + 1) / quizSteps.length} onBack={back} step={quizAt + 1} total={quizSteps.length} />}

      <KeyboardSafe>
        {step === 'tour' ? (
          <Tour onDone={next} />
        ) : (
          <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <StepIn key={step} dir={dir}>
              {PIP_SAYS[step] && <PipAsks text={PIP_SAYS[step]!} avatar={avatar} />}

              {step === 'goals' && (
                <View style={s.list}>
                  {GOAL_OPTIONS.map((g) => (
                    <OptionCard key={g.id} multi icon={g.icon} title={g.title} sub={g.sub} selected={prefs.goals.includes(g.id)} onPress={() => toggleGoal(g.id)} />
                  ))}
                </View>
              )}

              {step === 'sitting' && (
                <View style={s.list}>
                  {SITTING_OPTIONS.map((o) => (
                    <OptionCard key={o.id} icon={o.icon} title={o.title} sub={o.sub} selected={prefs.sitting === o.id} onPress={() => set({ sitting: o.id })} />
                  ))}
                </View>
              )}

              {step === 'level' && (
                <View style={s.list}>
                  {LEVEL_OPTIONS.map((o) => (
                    <OptionCard key={o.id} icon={o.icon} title={o.title} sub={o.sub} selected={prefs.level === o.id} onPress={() => set({ level: o.id })} />
                  ))}
                </View>
              )}

              {step === 'time' && (
                <View style={{ gap: S.xl }}>
                  <View style={{ gap: S.sm }}>
                    <Text style={s.label}>Minutes per session</Text>
                    <View style={s.row}>
                      {MINUTE_OPTIONS.map((o) => (
                        <TileChoice key={o.id} title={o.title} sub={o.sub} selected={prefs.minutes === o.id} onPress={() => set({ minutes: o.id })} />
                      ))}
                    </View>
                  </View>
                  <View style={{ gap: S.sm }}>
                    <Text style={s.label}>Days per week</Text>
                    <View style={s.row}>
                      {DAYS.map((d) => (
                        <TileChoice key={d} title={String(d)} selected={prefs.days === d} onPress={() => set({ days: d })} label={`${d} days a week`} />
                      ))}
                    </View>
                    <Text style={s.small}>Most people stick with it best at 3 to 4 days. You can change this any time.</Text>
                  </View>
                </View>
              )}

              {step === 'avoid' && (
                <View style={s.list}>
                  {AVOID_OPTIONS.map((o) => (
                    <OptionCard key={o.id} multi icon={o.icon} title={o.title} sub={o.sub} selected={prefs.avoid.includes(o.id)} onPress={() => toggleAvoid(o.id)} />
                  ))}
                  <OptionCard icon="emoticon-happy-outline" title="Nothing, I’m good" selected={prefs.avoid.length === 0} onPress={() => set({ avoid: [] })} />
                  <Text style={s.small}>Pip Coach isn’t medical advice. If something hurts, stop and check with a doctor or physio.</Text>
                </View>
              )}

              {step === 'name' && (
                <View style={{ gap: S.xl }}>
                  <AvatarPicker value={avatar} onChange={setAvatar} />
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Your first name (optional)"
                    placeholderTextColor={C.muted}
                    style={s.input}
                    maxLength={24}
                    returnKeyType="next"
                    onSubmitEditing={next}
                    accessibilityLabel="Your first name"
                  />
                </View>
              )}

              {step === 'camera' && (
                <View style={s.center}>
                  <PulseIcon icon={cam.hasPermission ? 'check-circle-outline' : 'camera-outline'} />
                  <Text style={[T.title, s.centerText]}>{cam.hasPermission ? 'Camera ready!' : 'I need to see you'}</Text>
                  <Text style={[s.lead, s.centerText]}>
                    I track 17 points on your body to check your form. The video never leaves your phone and is never saved.
                  </Text>
                </View>
              )}

              {step === 'remind' && (
                <View style={s.center}>
                  <PulseIcon icon="bell-ring-outline" />
                  <Text style={[T.title, s.centerText]}>Want a nudge?</Text>
                  <Text style={[s.lead, s.centerText]}>
                    {postureFocus
                      ? 'I can remind you to check your posture every hour on weekdays (9 to 5), and nudge you in the evening so you keep your streak.'
                      : 'I can remind you to train every day at 6 pm, and nudge you in the evening so you keep your streak.'}
                  </Text>
                  <Text style={[s.small, s.centerText]}>Change times or turn these off any time in Settings.</Text>
                </View>
              )}

              {step === 'building' && (
                <Building
                  prefs={prefs}
                  avatar={avatar}
                  onStart={apply}
                  onDone={() => {
                    setDir(1);
                    setIdx(steps.indexOf('ready'));
                  }}
                />
              )}

              {step === 'ready' && <Ready prefs={prefs} name={name} avatar={avatar} remindOff={remind === 'off'} />}
            </StepIn>
          </ScrollView>
        )}

      {step !== 'tour' && step !== 'building' && (
        <View style={s.footer}>
          {step === 'goals' && <Button label={prefs.goals.length ? 'Continue' : 'Pick at least one'} onPress={next} disabled={!prefs.goals.length} />}
          {(step === 'sitting' || step === 'level' || step === 'time' || step === 'avoid') && <Button label="Continue" icon="arrow-right" onPress={next} />}
          {step === 'name' && <Button label={name.trim() ? `Nice to meet you, ${name.trim()}!` : 'Continue'} icon="arrow-right" onPress={next} />}
          {step === 'camera' &&
            (cam.hasPermission ? (
              <Button label="Continue" icon="arrow-right" onPress={next} />
            ) : (
              <>
                <Button label="Allow camera" icon="camera" onPress={() => cam.requestPermission().then((ok) => ok && next())} />
                <Button label="Not now" variant="outline" onPress={next} />
              </>
            ))}
          {step === 'remind' && (
            <>
              <Button label="Yes, remind me" icon="bell-outline" onPress={enableReminders} />
              <Button label="Not now" variant="outline" onPress={() => (setRemind('off'), next())} />
            </>
          )}
          {step === 'ready' && (
            <>
              {postureFocus && <Button label="Check my posture (10 seconds)" icon="camera-front-variant" onPress={() => finish('spot')} />}
              <Button label="Start my first session" icon="play" variant={postureFocus ? 'outline' : 'primary'} onPress={() => finish('session')} />
              <Button label="Explore the app first" variant="outline" onPress={() => finish('explore')} />
            </>
          )}
        </View>
      )}
      </KeyboardSafe>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------- pieces

/** Slides each step in from the side it's coming from. */
function StepIn({ children, dir }: { children: React.ReactNode; dir: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  if (prefersReducedMotion()) return <View style={{ gap: S.lg }}>{children}</View>;
  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [36 * dir, 0] });
  return <Animated.View style={{ gap: S.lg, opacity: v, transform: [{ translateX }] }}>{children}</Animated.View>;
}

function QuizHeader({ progress, onBack, step, total }: { progress: number; onBack: () => void; step: number; total: number }) {
  const v = useRef(new Animated.Value(progress)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: progress, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [progress, v]);
  return (
    <View style={s.top}>
      <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={s.backBtn}>
        <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
      </Pressable>
      <View style={s.bar} accessible accessibilityLabel={`Step ${step} of ${total}`}>
        <Animated.View style={[s.barFill, { width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      </View>
      <Text style={[s.stepCount, tabular]}>
        {step}/{total}
      </Text>
    </View>
  );
}

/** Pip asking the question, so the quiz feels like a chat rather than a form. */
function PipAsks({ text, avatar }: { text: string; avatar: AvatarStyle }) {
  return (
    <View style={s.ask}>
      <Mascot size={58} mood="coaching" theme={avatar} />
      <View style={s.askBubble}>
        <View style={s.askTail} />
        <Text style={s.askText} accessibilityRole="header">
          {text}
        </Text>
      </View>
    </View>
  );
}

/** Icon in a soft circle with a slow "breathing" ring behind it. */
function PulseIcon({ icon }: { icon: IconName }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={s.pulseWrap}>
      <Animated.View
        style={[
          s.pulseRing,
          { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.45] }) }] },
        ]}
      />
      <PopIn>
        <View style={s.bigIcon}>
          <MaterialCommunityIcons name={icon} size={48} color={C.link} />
        </View>
      </PopIn>
    </View>
  );
}

// ---------------------------------------------------------------- intro

const ORBIT = ['squat', 'neckstretch', 'plank', 'jack', 'bridge', 'yraise'];
const ORBIT_R = 128;

function Intro({ avatar, onNext, onSkip, returning }: { avatar: AvatarStyle; onNext: () => void; onSkip?: () => void; returning?: boolean }) {
  const reduced = prefersReducedMotion();
  const word = 'Pip Coach'.split('');
  const v = (x: number) => new Animated.Value(reduced ? x : 0);
  const drop = useRef(v(1)).current; // Pip falls in
  const squash = useRef(new Animated.Value(0)).current; // landing squash
  const letters = useRef(word.map(() => v(1))).current;
  const swoosh = useRef(v(1)).current;
  const tag = useRef(v(1)).current;
  const chips = useRef([0, 1, 2].map(() => v(1))).current;
  const cta = useRef(v(1)).current;
  const orbitIn = useRef(v(1)).current;
  const float = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const bg = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) return;
    const spring = (x: Animated.Value, o: Partial<Animated.SpringAnimationConfig> = {}) =>
      Animated.spring(x, { toValue: 1, useNativeDriver: true, friction: 6, tension: 120, ...o });
    const ease = (x: Animated.Value, duration: number) => Animated.timing(x, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    Animated.sequence([
      Animated.delay(200),
      // Fall, then a quick squash-and-stretch on landing.
      Animated.timing(drop, { toValue: 1, duration: 520, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(squash, { toValue: 1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(squash, { toValue: 0, friction: 4, tension: 160, useNativeDriver: true }),
      ]),
      Animated.parallel([
        ease(orbitIn, 600),
        Animated.stagger(45, letters.map((l) => spring(l, { tension: 150 }))),
      ]),
      ease(swoosh, 420),
      ease(tag, 380),
      Animated.stagger(90, chips.map((c) => spring(c, { friction: 5, tension: 160 }))),
      ease(cta, 360),
    ]).start();
    const loop = (x: Animated.Value, ms: number, yoyo = true) =>
      Animated.loop(
        yoyo
          ? Animated.sequence([
              Animated.timing(x, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
              Animated.timing(x, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            ])
          : Animated.timing(x, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }),
      );
    const loops = [loop(float, 2600), loop(orbit, 22000, false), loop(twinkle, 1800, false), loop(bg, 5200), loop(pulse, 1100)];
    const ringLoop = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loops.forEach((l) => l.start());
    ringLoop.start();
    return () => {
      loops.forEach((l) => l.stop());
      ringLoop.stop();
    };
  }, [reduced, drop, squash, letters, swoosh, tag, chips, cta, orbitIn, float, orbit, twinkle, ring, bg, pulse]);

  const sparkle = (i: number) => ({
    opacity: twinkle.interpolate({ inputRange: [0, 0.5, 1], outputRange: i % 2 ? [0.15, 1, 0.15] : [1, 0.15, 1] }),
    transform: [{ scale: twinkle.interpolate({ inputRange: [0, 0.5, 1], outputRange: i % 2 ? [0.6, 1.1, 0.6] : [1.1, 0.6, 1.1] }) }],
  });
  const up = (x: Animated.Value, d = 18) => ({ opacity: x, transform: [{ translateY: x.interpolate({ inputRange: [0, 1], outputRange: [d, 0] }) }] });
  const spin = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const unspin = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });

  return (
    <SafeAreaView style={s.introScreen} edges={['top', 'bottom', 'left', 'right']}>
      {/* Two soft gradients cross-fading behind everything */}
      <LinearGradient colors={[C.pipFrom, C.bg, C.pipTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: bg }]}>
        <LinearGradient colors={[C.pipTo, C.bg, C.accentSoft]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View style={[s.blob, s.blobA, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) }] }]} />
      <Animated.View style={[s.blob, s.blobC, { transform: [{ translateX: float.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]} />

      <View style={s.introCenter}>
        <View style={s.pipStage}>
          {!reduced && (
            <Animated.View
              style={[
                s.ring,
                { opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.6] }) }] },
              ]}
            />
          )}
          {/* Exercise bubbles orbiting Pip (icons counter-rotate to stay upright) */}
          <Animated.View pointerEvents="none" style={[s.orbit, { opacity: orbitIn, transform: [{ rotate: spin }, { scale: orbitIn.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
            {ORBIT.map((id, i) => {
              const a = (i / ORBIT.length) * Math.PI * 2;
              return (
                <Animated.View key={id} style={[s.orbitItem, { left: ORBIT_R + Math.cos(a) * ORBIT_R - 21, top: ORBIT_R + Math.sin(a) * ORBIT_R - 21, transform: [{ rotate: unspin }] }]}>
                  <LinearGradient colors={tintFor(id).grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.orbitBubble}>
                    <ExerciseIcon id={id} size={24} color="#FFFFFF" />
                  </LinearGradient>
                </Animated.View>
              );
            })}
          </Animated.View>
          <Animated.View
            style={{
              opacity: drop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
              transform: [
                { translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-360, 0] }) },
                { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
                { scaleX: squash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) },
                { scaleY: squash.interpolate({ inputRange: [0, 1], outputRange: [1, 0.82] }) },
              ],
            }}
          >
            <Mascot size={150} mood="cheer" theme={avatar} />
          </Animated.View>
          {[
            { left: 10, top: 30, size: 18 },
            { right: 6, top: 14, size: 24 },
            { right: 18, bottom: 34, size: 14 },
            { left: 24, bottom: 14, size: 12 },
          ].map(({ size, ...pos }, i) => (
            <Animated.View key={i} style={[s.sparkle, pos, reduced ? null : sparkle(i)]} pointerEvents="none">
              <Sparkle size={size} color={i % 2 ? C.xp : C.accent} opacity={1} />
            </Animated.View>
          ))}
        </View>

        <View style={{ alignItems: 'center' }}>
          <View style={s.word} accessible accessibilityRole="header" accessibilityLabel="Pip Coach">
            {word.map((ch, i) => (
              <AnimatedText
                key={i}
                style={[
                  s.wordChar,
                  ch === ' ' && { width: 12 },
                  {
                    opacity: letters[i],
                    transform: [
                      { translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
                      { scale: letters[i].interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                    ],
                  },
                ]}
                importantForAccessibility="no"
              >
                {ch}
              </AnimatedText>
            ))}
          </View>
          <Animated.View style={[s.swoosh, { opacity: swoosh, transform: [{ scaleX: swoosh }] }]}>
            <LinearGradient colors={[C.accent, C.xp]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>

        <Animated.View style={[up(tag), { alignItems: 'center', gap: S.sm }]}>
          <Text style={s.tagline}>
            {returning ? 'New look, 22 exercises and plans made for you. Answer 5 quick questions and I’ll tailor everything.' : 'Your pocket coach for better posture and perfect form.'}
          </Text>
        </Animated.View>
        <View style={s.tagChips}>
          {[
            { icon: 'eye-check-outline', text: 'Live form check' },
            { icon: 'human-handsup', text: 'Posture' },
            { icon: 'shield-lock-outline', text: 'Private' },
          ].map((c, i) => (
            <Animated.View key={c.text} style={{ opacity: chips[i], transform: [{ scale: chips[i].interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }}>
              <View style={s.tagChip}>
                <MaterialCommunityIcons name={c.icon as IconName} size={14} color={C.link} />
                <Text style={s.tagChipText}>{c.text}</Text>
              </View>
            </Animated.View>
          ))}
        </View>
      </View>

      <Animated.View style={[s.introFooter, up(cta, 12)]}>
        <Animated.View style={{ transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) }] }}>
          <Button label={returning ? 'Personalize my plan' : 'Let’s get started'} icon="arrow-right" onPress={onNext} />
        </Animated.View>
        {onSkip ? (
          <Button label="Not now, keep my current setup" variant="outline" onPress={onSkip} />
        ) : (
          <Text style={[s.small, s.centerText]}>Takes about a minute. I’ll build a plan just for you.</Text>
        )}
      </Animated.View>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------- tour

const SLIDES: ReadonlyArray<{ title: string; text: string; demo?: string; icon?: IconName; chips: string[] }> = [
  {
    title: 'I coach your form, live',
    text: 'Prop up your phone and move. I track 17 points on your body, count your reps and tell you exactly how to fix your form.',
    demo: 'squat',
    chips: ['22 exercises', 'Rep counting', 'Voice coaching'],
  },
  {
    title: 'Better posture, for good',
    text: 'Get a Posture Score in 20 seconds, catch slouching while you work, and fix it with short guided routines.',
    demo: 'posture',
    chips: ['Posture Scan', 'Desk breaks', 'Neck relief'],
  },
  {
    title: 'Made for you, private by design',
    text: 'A few quick questions and I’ll build your plan. Your camera video never leaves your phone and is never saved.',
    icon: 'shield-lock-outline',
    chips: ['Personal plan', 'Works offline', 'No video saved'],
  },
];

function Tour({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const ref = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const last = page === SLIDES.length - 1;
  const goNext = () => (last ? onDone() : ref.current?.scrollTo({ x: (page + 1) * width, animated: true }));

  return (
    <View style={{ flex: 1 }}>
      <View style={s.tourTop}>
        <View style={{ width: 60 }} />
        <View style={s.tourDots}>
          {SLIDES.map((_, i) => (
            <Animated.View
              key={i}
              style={[
                s.tourDot,
                {
                  opacity: x.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [0.35, 1, 0.35], extrapolate: 'clamp' }),
                  transform: [{ scaleX: x.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [1, 2.6, 1], extrapolate: 'clamp' }) }],
                },
              ]}
            />
          ))}
        </View>
        <Pressable onPress={onDone} hitSlop={10} accessibilityRole="button" accessibilityLabel="Skip intro" style={{ width: 60, alignItems: 'flex-end' }}>
          <Text style={s.skip}>Skip</Text>
        </Pressable>
      </View>
      <Animated.ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {SLIDES.map((sl, i) => {
          const range = [(i - 1) * width, i * width, (i + 1) * width];
          const parallax = { transform: [{ translateX: x.interpolate({ inputRange: range, outputRange: [width * 0.25, 0, -width * 0.25] }) }] };
          const fade = { opacity: x.interpolate({ inputRange: range, outputRange: [0, 1, 0] }) };
          return (
            <View key={sl.title} style={[s.slide, { width }]}>
              <Animated.View style={[s.slideArt, parallax]}>
                <GradientCard from={C.pipFrom} to={C.pipTo} style={s.slideCard}>
                  {sl.demo ? (
                    <DemoCard exerciseId={sl.demo} height={220} />
                  ) : (
                    <View style={s.slideIconWrap}>
                      <View style={s.slideIcon}>
                        <MaterialCommunityIcons name={sl.icon!} size={64} color={C.accentInk} />
                      </View>
                      <View style={s.slideMiniRow}>
                        {['neckstretch', 'squat', 'bridge', 'jack'].map((id) => (
                          <View key={id} style={[s.slideMini, { backgroundColor: tintFor(id).grad[1] }]}>
                            <ExerciseIcon id={id} size={24} color="#FFFFFF" />
                          </View>
                        ))}
                      </View>
                    </View>
                  )}
                </GradientCard>
              </Animated.View>
              <Animated.View style={[{ gap: S.sm, alignItems: 'center' }, fade]}>
                <Text style={[T.display, s.centerText, { fontSize: 27, lineHeight: 34 }]}>{sl.title}</Text>
                <Text style={[s.lead, s.centerText]}>{sl.text}</Text>
                <View style={s.tagChips}>
                  {sl.chips.map((c) => (
                    <View key={c} style={s.tagChip}>
                      <MaterialCommunityIcons name="check" size={14} color={C.good} />
                      <Text style={s.tagChipText}>{c}</Text>
                    </View>
                  ))}
                </View>
              </Animated.View>
            </View>
          );
        })}
      </Animated.ScrollView>
      <View style={s.footer}>
        <Button label={last ? 'Build my plan' : 'Next'} icon={last ? 'auto-fix' : 'arrow-right'} onPress={goNext} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- building + ready

function Building({ prefs, avatar, onStart, onDone }: { prefs: Prefs; avatar: AvatarStyle; onStart: () => Promise<void>; onDone: () => void }) {
  const [p, setP] = useState(0);
  const plan = templateById(planFor(prefs));
  const items = useMemo(
    () => [
      `Reading your goals: ${prefs.goals.length} picked`,
      prefs.avoid.length ? `Leaving out moves that load your ${prefs.avoid.join(' and ')}` : 'Choosing exercises that suit you',
      `Setting ${LEVEL_OPTIONS[prefs.level - 1].title.toLowerCase()} targets`,
      `Building your ${plan.title} plan`,
    ],
    [prefs, plan.title],
  );
  useEffect(() => {
    onStart().catch(() => {});
    const start = Date.now();
    const D = prefersReducedMotion() ? 500 : 1400;
    let done = false;
    const id = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / D);
      setP(t);
      if (t >= 1 && !done) {
        done = true;
        clearInterval(id);
        setTimeout(onDone, 250);
      }
    }, 33);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const eased = 1 - (1 - p) ** 3;
  return (
    <View style={[s.center, { paddingTop: S.xxxl }]}>
      <ProgressRing progress={eased} size={170} stroke={10} color={C.accent} accessibilityLabel={`Building your plan, ${Math.round(eased * 100)} percent`}>
        <Mascot size={110} mood="coaching" theme={avatar} />
      </ProgressRing>
      <Text style={[T.title, s.centerText]} accessibilityLiveRegion="polite">
        Building your plan…
      </Text>
      <View style={s.checks}>
        {items.map((t, i) => {
          const on = eased > (i + 0.6) / items.length;
          return (
            <View key={t} style={[s.checkRow, !on && { opacity: 0.35 }]}>
              {on ? (
                <PopIn>
                  <View style={s.checkOn}>
                    <MaterialCommunityIcons name="check" size={14} color={C.accentInk} />
                  </View>
                </PopIn>
              ) : (
                <View style={s.checkOff} />
              )}
              <Text style={s.checkText}>{t}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Ready({ prefs, name, avatar, remindOff }: { prefs: Prefs; name: string; avatar: AvatarStyle; remindOff: boolean }) {
  const plan = templateById(planFor(prefs));
  const first = nextSession(startPlan(plan.id, new Date(), planSetsFor(prefs)))!;
  const picks = forYouIds(prefs, 6);
  return (
    <View style={{ gap: S.lg }}>
      <Confetti />
      <View style={s.center}>
        <PopIn>
          <Mascot size={96} mood="proud" theme={avatar} />
        </PopIn>
        <Text style={[T.title, s.centerText]}>Your plan is ready{name.trim() ? `, ${name.trim()}` : ''}!</Text>
      </View>

      <FadeSlideIn delay={120}>
        <GradientCard from={C.accent} to={C.accentDeep} style={s.planCard}>
          <View style={s.planHead}>
            <View style={s.planIcon}>
              <MaterialCommunityIcons name={plan.icon as IconName} size={28} color={C.accentInk} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.planCaption}>YOUR 4-WEEK PLAN</Text>
              <Text style={s.planTitle}>{plan.title}</Text>
            </View>
          </View>
          <Text style={s.planSub}>{plan.subtitle}</Text>
          <View style={s.planFirst}>
            <Text style={s.planFirstCaption}>FIRST SESSION · ~{estimateMinutes(first.steps)} MIN</Text>
            <Text style={s.planFirstTitle}>{first.title}</Text>
            <View style={s.planSteps}>
              {first.steps.map((st, i) => (
                <PopIn key={`${st.exerciseId}-${i}`} delay={350 + i * 90}>
                  <View style={s.planStep}>
                    <ExerciseIcon id={st.exerciseId} size={22} color="#FFFFFF" />
                    <Text style={s.planStepText} numberOfLines={1}>
                      {exerciseById(st.exerciseId).shortName}
                    </Text>
                  </View>
                </PopIn>
              ))}
            </View>
          </View>
        </GradientCard>
      </FadeSlideIn>

      <View style={{ gap: S.sm }}>
        <Text style={s.label}>Built around your answers</Text>
        {reasons(prefs).map((r, i) => (
          <FadeSlideIn key={r.text} delay={260 + i * 70}>
            <View style={s.reason}>
              <View style={s.reasonIcon}>
                <MaterialCommunityIcons name={r.icon as IconName} size={18} color={C.link} />
              </View>
              <Text style={s.reasonText}>{r.text}</Text>
            </View>
          </FadeSlideIn>
        ))}
      </View>

      <View style={{ gap: S.sm }}>
        <Text style={s.label}>Picked for you</Text>
        <View style={s.picks}>
          {picks.map((id, i) => (
            <PopIn key={id} delay={500 + i * 80}>
              <View style={s.pick}>
                <GradientCard from={tintFor(id).grad[0]} to={tintFor(id).grad[1]} style={s.pickIcon} bubbles={false}>
                  <ExerciseIcon id={id} size={30} color="#FFFFFF" />
                </GradientCard>
                <Text style={s.pickText} numberOfLines={1}>
                  {exerciseById(id).shortName}
                </Text>
              </View>
            </PopIn>
          ))}
        </View>
      </View>
      {remindOff && <Text style={[s.small, s.centerText]}>Reminders are off. You can turn them on in Settings.</Text>}
    </View>
  );
}

const s = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    top: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md },
    backBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
    bar: { flex: 1, height: 10, borderRadius: 5, backgroundColor: C.panel3, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: 5, backgroundColor: C.accent },
    stepCount: { color: C.muted, fontSize: 13, fontWeight: '800', minWidth: 34, textAlign: 'right' },
    body: { flexGrow: 1, paddingHorizontal: S.xl, paddingTop: S.sm, paddingBottom: S.lg },
    center: { alignItems: 'center', gap: S.md },
    centerText: { textAlign: 'center' },
    lead: { color: C.muted, fontSize: 16, lineHeight: 23 },
    small: { color: C.muted, fontSize: 13, lineHeight: 18 },
    label: { ...T.caption, color: C.muted },
    list: { gap: S.sm + 2 },
    row: { flexDirection: 'row', gap: S.sm },
    input: { backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 2, borderColor: C.line, paddingHorizontal: S.lg, paddingVertical: 14, color: C.text, fontSize: 18, fontWeight: '700' },
    footer: { paddingHorizontal: S.xl, paddingBottom: S.lg, paddingTop: S.sm, gap: S.sm },
    ask: { flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.xs },
    askBubble: { flex: 1, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 12, ...SHADOW.sm },
    askTail: { position: 'absolute', left: -7, top: 20, width: 14, height: 14, backgroundColor: C.panel, borderLeftWidth: 1, borderBottomWidth: 1, borderColor: C.line, transform: [{ rotate: '45deg' }], borderRadius: 3 },
    askText: { color: C.text, fontSize: 17, lineHeight: 23, fontWeight: '900' },
    pulseWrap: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center', marginBottom: S.sm },
    pulseRing: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: C.accent },
    bigIcon: { width: 110, height: 110, borderRadius: 55, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: C.panel },

    introScreen: { flex: 1, backgroundColor: C.bg, overflow: 'hidden' },
    blob: { position: 'absolute', borderRadius: 999 },
    blobA: { width: 320, height: 320, backgroundColor: C.pipFrom, top: -90, left: -110 },
    blobB: { width: 260, height: 260, backgroundColor: C.pipTo, top: 120, right: -120 },
    blobC: { width: 220, height: 220, backgroundColor: C.accentSoft, bottom: -60, left: -40 },
    introCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.xl, gap: S.lg },
    pipStage: { width: 280, height: 280, alignItems: 'center', justifyContent: 'center' },
    orbit: { position: 'absolute', width: ORBIT_R * 2, height: ORBIT_R * 2 },
    orbitItem: { position: 'absolute', width: 42, height: 42 },
    orbitBubble: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#FFFFFF', ...SHADOW.sm },
    swoosh: { height: 6, width: 150, borderRadius: 3, overflow: 'hidden', marginTop: 2 },
    ring: { position: 'absolute', width: 170, height: 170, borderRadius: 85, borderWidth: 3, borderColor: C.accent },
    sparkle: { position: 'absolute' },
    word: { flexDirection: 'row', alignItems: 'flex-end' },
    wordChar: { color: C.text, fontSize: 42, lineHeight: 50, fontWeight: '900', letterSpacing: -0.5 },
    tagline: { color: C.muted, fontSize: 17, lineHeight: 24, fontWeight: '700', textAlign: 'center', maxWidth: 300 },
    tagChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: S.xs },
    tagChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.panel, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, paddingHorizontal: 11, paddingVertical: 6, ...SHADOW.sm },
    tagChipText: { color: C.text, fontSize: 12.5, fontWeight: '800' },
    introFooter: { paddingHorizontal: S.xl, paddingBottom: S.lg, gap: S.sm },

    tourTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.xl, paddingVertical: S.md, minHeight: 60 },
    tourDots: { flexDirection: 'row', gap: 14, alignItems: 'center' },
    tourDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
    skip: { color: C.link, fontSize: 15, fontWeight: '800' },
    slide: { paddingHorizontal: S.xl, gap: S.xl, justifyContent: 'center' },
    slideArt: { alignItems: 'stretch' },
    slideCard: { padding: S.md, borderRadius: R.xxl, minHeight: 246, justifyContent: 'center', ...SHADOW.md },
    slideIconWrap: { alignItems: 'center', gap: S.lg, paddingVertical: S.lg },
    slideIcon: { width: 120, height: 120, borderRadius: 60, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', ...SHADOW.accent },
    slideMiniRow: { flexDirection: 'row', gap: S.sm },
    slideMini: { width: 46, height: 46, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },

    checks: { alignSelf: 'stretch', gap: S.md, marginTop: S.md, paddingHorizontal: S.md },
    checkRow: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    checkOn: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    checkOff: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.panel3 },
    checkText: { flex: 1, color: C.text, fontSize: 15, fontWeight: '700' },

    planCard: { padding: S.xl, gap: S.md, borderRadius: R.xxl },
    planHead: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    planIcon: { width: 52, height: 52, borderRadius: R.lg, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
    planCaption: { ...T.caption, color: 'rgba(255,255,255,0.9)' },
    planTitle: { color: C.accentInk, fontSize: 22, fontWeight: '900' },
    planSub: { color: C.accentInk, fontSize: 14, lineHeight: 20, fontWeight: '600' },
    planFirst: { backgroundColor: 'rgba(0,0,0,0.16)', borderRadius: R.lg, padding: S.md, gap: 4 },
    planFirstCaption: { ...T.caption, color: 'rgba(255,255,255,0.9)' },
    planFirstTitle: { color: C.accentInk, fontSize: 17, fontWeight: '900' },
    planSteps: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
    planStep: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: R.pill, paddingLeft: 6, paddingRight: 10, paddingVertical: 4 },
    planStepText: { color: C.accentInk, fontSize: 12.5, fontWeight: '800' },
    reason: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: S.md, ...SHADOW.sm },
    reasonIcon: { width: 36, height: 36, borderRadius: R.sm, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
    reasonText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 20, fontWeight: '700' },
    picks: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    pick: { width: 96, alignItems: 'center', gap: 6, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, paddingVertical: S.md, ...SHADOW.sm },
    pickIcon: { width: 52, height: 52, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    pickText: { color: C.text, fontSize: 12.5, fontWeight: '800', maxWidth: 86 },
  }),
);
