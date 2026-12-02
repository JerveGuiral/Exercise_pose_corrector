import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission } from 'react-native-vision-camera';

import { Mascot } from '../components/Mascot';
import { Button, FadeSlideIn } from '../components/ui';
import { recommendNext } from '../core/habits';
import type { FitnessGoal } from '../core/models';
import { useNav } from '../navigation';
import { requestPermission as requestNotifications } from '../services/reminders';
import { saveOnboarded } from '../services/storage';
import { C, R, S, SHADOW, T, themed } from '../theme';
import { Text, TextInput } from '../components/Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const FOCUS: ReadonlyArray<{ id: FitnessGoal; title: string; sub: string; icon: IconName }> = [
  { id: 'posture', title: 'Fix my posture', sub: 'I sit a lot for work or school. Help me stop slouching.', icon: 'human-handsup' },
  { id: 'strength', title: 'Get stronger', sub: 'Coach my form on squats, push-ups and more at home.', icon: 'arm-flex' },
  { id: 'active', title: 'A bit of both', sub: 'Better posture plus short daily workouts.', icon: 'run-fast' },
];

const STEPS = 6;

export function OnboardingScreen() {
  const nav = useNav();
  const { profile, updateProfile, reminders, updateReminders } = nav;
  const cam = useCameraPermission();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<FitnessGoal>(profile.goal);
  const [name, setName] = useState(profile.name);
  const [remind, setRemind] = useState<'on' | 'off' | null>(null);

  const next = () => setStep((s) => Math.min(STEPS - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));
  const postureFocus = goal !== 'strength';

  const finish = async (startNow: boolean) => {
    updateProfile({ ...profile, goal, name: name.trim() });
    await saveOnboarded();
    const first = recommendNext([], goal);
    nav.reset(startNow ? [{ name: 'home' }, { name: 'workout', exerciseId: first.exerciseId }] : [{ name: 'home' }]);
  };

  const enableReminders = async () => {
    const ok = await requestNotifications().catch(() => false);
    setRemind(ok ? 'on' : 'off');
    if (ok) updateReminders({ ...reminders, posture: postureFocus, daily: !postureFocus || goal === 'active', streakSaver: true });
    next();
  };

  const first = recommendNext([], goal);

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom', 'left', 'right']}>
      <View style={s.top}>
        {step > 0 ? (
          <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={s.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
        <View style={s.dots} accessible accessibilityLabel={`Step ${step + 1} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={[s.dot, i === step && s.dotOn, i < step && s.dotDone]} />
          ))}
        </View>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {step === 0 && (
            <FadeSlideIn key="welcome" style={s.center}>
              <Mascot size={120} mood="happy" theme={profile.avatar} />
              <Text style={[T.display, s.centerText]}>Hi, I'm Pip!</Text>
              <Text style={[s.lead, s.centerText]}>Your pocket coach for better posture and better form. All you need is your phone's camera.</Text>
              <View style={s.points}>
                <Point icon="eye-check-outline" text="I watch your form live and tell you how to fix it." />
                <Point icon="human-handsup" text="I catch slouching while you work or study." />
                <Point icon="shield-lock-outline" text="Everything stays on your phone. No video is saved." />
              </View>
            </FadeSlideIn>
          )}

          {step === 1 && (
            <FadeSlideIn key="focus" style={{ gap: S.md }}>
              <Text style={T.title}>What brings you here?</Text>
              <Text style={s.lead}>I'll suggest what to do each day based on this. You can change it any time.</Text>
              {FOCUS.map((f) => {
                const on = goal === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setGoal(f.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${f.title}. ${f.sub}`}
                    style={({ pressed }) => [s.option, on && s.optionOn, pressed && { transform: [{ scale: 0.98 }] }]}
                  >
                    <View style={[s.optionIcon, on && { backgroundColor: C.accent }]}>
                      <MaterialCommunityIcons name={f.icon} size={26} color={on ? C.accentInk : C.accent} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={T.headline}>{f.title}</Text>
                      <Text style={s.optionSub}>{f.sub}</Text>
                    </View>
                    <MaterialCommunityIcons name={on ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={on ? C.accent : C.muted} />
                  </Pressable>
                );
              })}
            </FadeSlideIn>
          )}

          {step === 2 && (
            <FadeSlideIn key="name" style={{ gap: S.md }}>
              <Text style={T.title}>What should I call you?</Text>
              <Text style={s.lead}>Optional. I'll use it when I cheer you on.</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Your first name"
                placeholderTextColor={C.muted}
                style={s.input}
                maxLength={24}
                autoFocus
                returnKeyType="next"
                onSubmitEditing={next}
                accessibilityLabel="Your first name"
              />
            </FadeSlideIn>
          )}

          {step === 3 && (
            <FadeSlideIn key="camera" style={s.center}>
              <View style={s.bigIcon}>
                <MaterialCommunityIcons name={cam.hasPermission ? 'check-circle-outline' : 'camera-outline'} size={48} color={C.link} />
              </View>
              <Text style={[T.title, s.centerText]}>{cam.hasPermission ? 'Camera ready!' : 'I need to see you'}</Text>
              <Text style={[s.lead, s.centerText]}>
                I track 17 points on your body to check your form. The video never leaves your phone and is never saved.
              </Text>
            </FadeSlideIn>
          )}

          {step === 4 && (
            <FadeSlideIn key="remind" style={s.center}>
              <View style={s.bigIcon}>
                <MaterialCommunityIcons name="bell-ring-outline" size={48} color={C.link} />
              </View>
              <Text style={[T.title, s.centerText]}>Want a nudge?</Text>
              <Text style={[s.lead, s.centerText]}>
                {postureFocus
                  ? 'I can remind you to check your posture every hour on weekdays (9 to 5), and nudge you in the evening so you keep your streak.'
                  : 'I can remind you to train every day at 6 pm, and nudge you in the evening so you keep your streak.'}
              </Text>
              <Text style={[s.small, s.centerText]}>Change times or turn these off any time in Settings.</Text>
            </FadeSlideIn>
          )}

          {step === 5 && (
            <FadeSlideIn key="ready" style={{ gap: S.lg }}>
              <View style={s.center}>
                <Mascot size={96} mood="proud" theme={profile.avatar} />
                <Text style={[T.title, s.centerText]}>You're all set{name.trim() ? `, ${name.trim()}` : ''}!</Text>
                <Text style={[s.lead, s.centerText]}>Let's do your first session now. It takes about a minute.</Text>
              </View>
              <View style={s.firstCard}>
                <Text style={s.firstCaption}>YOUR FIRST SESSION</Text>
                <Text style={T.headline}>{first.title}</Text>
                <Text style={s.optionSub}>{first.reason}</Text>
                <View style={s.setup}>
                  <MaterialCommunityIcons name="cellphone-arrow-down" size={20} color={C.link} />
                  <Text style={s.setupText}>
                    {first.exerciseId === 'posture'
                      ? 'Lean your phone against your screen or a book at eye level, about an arm’s length away.'
                      : 'Lean your phone against a wall or chair, about 2 metres away, so your whole body is in view.'}
                  </Text>
                </View>
              </View>
            </FadeSlideIn>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={s.footer}>
        {step === 0 && <Button label="Get started" icon="arrow-right" onPress={next} />}
        {step === 1 && <Button label="Continue" onPress={next} />}
        {step === 2 && <Button label={name.trim() ? 'Continue' : 'Skip'} onPress={next} variant={name.trim() ? 'primary' : 'outline'} />}
        {step === 3 &&
          (cam.hasPermission ? (
            <Button label="Continue" onPress={next} />
          ) : (
            <>
              <Button label="Allow camera" icon="camera" onPress={() => cam.requestPermission().then((ok) => ok && next())} />
              <Button label="Not now" variant="outline" onPress={next} />
            </>
          ))}
        {step === 4 && (
          <>
            <Button label="Yes, remind me" icon="bell-outline" onPress={enableReminders} />
            <Button label="Not now" variant="outline" onPress={() => (setRemind('off'), next())} />
          </>
        )}
        {step === 5 && (
          <>
            <Button label={first.exerciseId === 'posture' ? 'Start posture check' : 'Start first workout'} icon="play" onPress={() => finish(true)} />
            <Button label="I'll look around first" variant="outline" onPress={() => finish(false)} />
            {remind === 'off' && <Text style={[s.small, s.centerText]}>Reminders are off. You can turn them on in Settings.</Text>}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

function Point({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={s.point}>
      <View style={s.pointIcon}>
        <MaterialCommunityIcons name={icon} size={20} color={C.link} />
      </View>
      <Text style={s.pointText}>{text}</Text>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.lg, paddingVertical: S.md },
  backBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.panel3 },
  dotOn: { width: 22, backgroundColor: C.accent },
  dotDone: { backgroundColor: C.accent, opacity: 0.45 },
  body: { flexGrow: 1, paddingHorizontal: S.xl, paddingVertical: S.lg, justifyContent: 'center' },
  center: { alignItems: 'center', gap: S.md },
  centerText: { textAlign: 'center' },
  lead: { color: C.muted, fontSize: 16, lineHeight: 23 },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 },
  points: { alignSelf: 'stretch', gap: S.md, marginTop: S.md },
  point: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: S.md, ...SHADOW.sm },
  pointIcon: { width: 40, height: 40, borderRadius: R.md, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1, color: C.text, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  option: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 2, borderColor: C.line, padding: S.lg, ...SHADOW.sm },
  optionOn: { borderColor: C.accent, backgroundColor: C.accentSoft },
  optionIcon: { width: 52, height: 52, borderRadius: R.lg, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  optionSub: { color: C.muted, fontSize: 14, lineHeight: 20 },
  input: { backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 2, borderColor: C.line, paddingHorizontal: S.lg, paddingVertical: 14, color: C.text, fontSize: 18, fontWeight: '700' },
  bigIcon: { width: 104, height: 104, borderRadius: 52, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: S.sm },
  firstCard: { backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: S.lg, gap: 6, ...SHADOW.md },
  firstCaption: { ...T.caption, color: C.link },
  setup: { flexDirection: 'row', gap: 10, backgroundColor: C.accentSoft, borderRadius: R.md, padding: S.md, marginTop: 6 },
  setupText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 20 },
  footer: { paddingHorizontal: S.xl, paddingBottom: S.lg, paddingTop: S.sm, gap: S.sm },
}));
