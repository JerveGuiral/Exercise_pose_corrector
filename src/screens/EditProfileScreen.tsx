import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarPicker, TileChoice } from '../components/Choice';
import { Button, Caption, FadeSlideIn, PressableScale, useToast } from '../components/ui';
import type { AvatarStyle } from '../core/models';
import {
  AVOID_OPTIONS,
  GOAL_OPTIONS,
  LEVEL_OPTIONS,
  MINUTE_OPTIONS,
  type Prefs,
  SITTING_OPTIONS,
  planFor,
  planSetsFor,
  prefsFromProfile,
  profileGoal,
  targetsFor,
} from '../core/personalize';
import { startPlan, templateById } from '../core/plans';
import { KeyboardSafe } from '../components/KeyboardSafe';
import { useNav } from '../navigation';
import { loadPlan, savePlan } from '../services/storage';
import { C, R, S, SHADOW, T, themed } from '../theme';
import { Text, TextInput } from '../components/Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const DAYS = [2, 3, 4, 5, 6];

/** Everything about you in one place: look, body, goals and how Pip should train you. */
export function EditProfileScreen() {
  const nav = useNav();
  const { profile, updateProfile, settings, updateSettings } = nav;
  const start = useMemo(() => prefsFromProfile(profile), [profile]);
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState<AvatarStyle>(profile.avatar);
  const [age, setAge] = useState(profile.age == null ? '' : String(profile.age));
  const [height, setHeight] = useState(String(profile.heightCm));
  const [weight, setWeight] = useState(String(profile.weightKg));
  const [prefs, setPrefs] = useState<Prefs>(start);
  const [updatePlan, setUpdatePlan] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const set = (patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch }));
  const toggleGoal = (g: Prefs['goals'][number]) =>
    setPrefs((p) => (p.goals.includes(g) ? { ...p, goals: p.goals.filter((x) => x !== g) } : { ...p, goals: [...p.goals, g].slice(-3) }));
  const toggleAvoid = (a: Prefs['avoid'][number]) => setPrefs((p) => ({ ...p, avoid: p.avoid.includes(a) ? p.avoid.filter((x) => x !== a) : [...p.avoid, a] }));

  const trainingChanged = JSON.stringify(prefs) !== JSON.stringify(start);
  const newPlan = templateById(planFor(prefs));

  const save = async () => {
    const a = parseInt(age, 10);
    const h = parseInt(height, 10);
    const w = parseInt(weight, 10);
    if (age.trim() && !(a > 5 && a < 120)) return setError('Age should be between 6 and 119, or left empty.');
    if (!(h >= 110 && h <= 230)) return setError('Height should be between 110 and 230 cm.');
    if (!(w >= 30 && w <= 200)) return setError('Weight should be between 30 and 200 kg.');
    if (!prefs.goals.length) return setError('Pick at least one goal.');
    setError(null);
    updateProfile({ ...profile, name: name.trim(), avatar, age: age.trim() ? a : null, heightCm: h, weightKg: w, prefs, goal: profileGoal(prefs), weeklyGoal: prefs.days });
    if (trainingChanged && updatePlan) {
      updateSettings({ ...settings, ...targetsFor(prefs) });
      const cur = await loadPlan();
      // Same plan: keep progress, just update sets. Different plan: start it fresh.
      if (cur && cur.templateId === newPlan.id) await savePlan({ ...cur, sets: planSetsFor(prefs) > 1 ? planSetsFor(prefs) : undefined });
      else await savePlan(startPlan(newPlan.id, new Date(), planSetsFor(prefs)));
    }
    toast.show('Profile saved', 'check-circle');
    setTimeout(() => nav.back(), 500);
  };

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={s.header}>
        <Pressable onPress={nav.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back without saving" style={s.iconBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Pressable>
        <Text style={[T.title, { flex: 1 }]}>Edit profile</Text>
        <Button label="Save" icon="check" onPress={save} style={s.saveTop} />
      </View>

      <KeyboardSafe>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <FadeSlideIn>
            <View style={s.card}>
              <AvatarPicker value={avatar} onChange={setAvatar} size={88} />
              <Field label="Name">
                <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={C.muted} style={s.input} maxLength={24} accessibilityLabel="Name" />
              </Field>
            </View>
          </FadeSlideIn>

          <FadeSlideIn delay={40}>
            <View style={s.card}>
              <Caption icon="human-male-height">Body</Caption>
              <View style={s.row}>
                <Field label="Age" flex>
                  <TextInput value={age} onChangeText={setAge} keyboardType="number-pad" placeholder="–" placeholderTextColor={C.muted} style={s.input} maxLength={3} accessibilityLabel="Age" />
                </Field>
                <Field label="Height, cm" flex>
                  <TextInput value={height} onChangeText={setHeight} keyboardType="number-pad" placeholder="170" placeholderTextColor={C.muted} style={s.input} maxLength={3} accessibilityLabel="Height in centimetres" />
                </Field>
                <Field label="Weight, kg" flex>
                  <TextInput value={weight} onChangeText={setWeight} keyboardType="number-pad" placeholder="65" placeholderTextColor={C.muted} style={s.input} maxLength={3} accessibilityLabel="Weight in kilograms" />
                </Field>
              </View>
            </View>
          </FadeSlideIn>

          <FadeSlideIn delay={80}>
            <View style={s.card}>
              <Caption icon="flag-outline">Goals (up to 3)</Caption>
              <View style={s.grid}>
                {GOAL_OPTIONS.map((g) => (
                  <Toggle half key={g.id} icon={g.icon} label={g.title} on={prefs.goals.includes(g.id)} onPress={() => toggleGoal(g.id)} />
                ))}
              </View>
            </View>
          </FadeSlideIn>

          <FadeSlideIn delay={120}>
            <View style={s.card}>
              <Caption icon="tune-variant">How I train you</Caption>
              <Field label="Sitting per day">
                <View style={s.row}>
                  {SITTING_OPTIONS.map((o) => (
                    <TileChoice key={o.id} title={o.id === 'low' ? '<4h' : o.id === 'mid' ? '4–8h' : '8h+'} selected={prefs.sitting === o.id} onPress={() => set({ sitting: o.id })} label={o.title} />
                  ))}
                </View>
              </Field>
              <Field label="Fitness level">
                <View style={s.row}>
                  {LEVEL_OPTIONS.map((o) => (
                    <TileChoice key={o.id} title={['', 'New', 'Active', 'Fit'][o.id]} sub={o.title} selected={prefs.level === o.id} onPress={() => set({ level: o.id })} label={o.title} />
                  ))}
                </View>
              </Field>
              <Field label="Minutes per session">
                <View style={s.row}>
                  {MINUTE_OPTIONS.map((o) => (
                    <TileChoice key={o.id} title={o.title} selected={prefs.minutes === o.id} onPress={() => set({ minutes: o.id })} />
                  ))}
                </View>
              </Field>
              <Field label="Active days per week">
                <View style={s.row}>
                  {DAYS.map((d) => (
                    <TileChoice key={d} title={String(d)} selected={prefs.days === d} onPress={() => set({ days: d })} label={`${d} days a week`} />
                  ))}
                </View>
              </Field>
              <Field label="Go easy on">
                <View style={s.row}>
                  {AVOID_OPTIONS.map((o) => (
                    <Toggle stacked key={o.id} icon={o.icon} label={o.title} on={prefs.avoid.includes(o.id)} onPress={() => toggleAvoid(o.id)} />
                  ))}
                </View>
              </Field>
            </View>
          </FadeSlideIn>

          {trainingChanged && (
            <FadeSlideIn>
              <PressableScale
                onPress={() => setUpdatePlan((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: updatePlan }}
                accessibilityLabel={`Also update my targets and switch to the ${newPlan.title} plan`}
                style={[s.updateRow, updatePlan && s.updateRowOn]}
              >
                <View style={[s.box, updatePlan && s.boxOn]}>{updatePlan && <MaterialCommunityIcons name="check" size={16} color={C.accentInk} />}</View>
                <View style={{ flex: 1 }}>
                  <Text style={s.updateTitle}>Update my plan to match</Text>
                  <Text style={s.updateSub}>
                    {newPlan.title} plan · {targetsFor(prefs).targetReps} reps / {targetsFor(prefs).holdSeconds} s · {targetsFor(prefs).sets} set{targetsFor(prefs).sets > 1 ? 's' : ''}
                  </Text>
                </View>
              </PressableScale>
            </FadeSlideIn>
          )}

          {error && (
            <View style={s.error} accessibilityLiveRegion="polite">
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color={C.bad} />
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}

          <Button label="Save changes" icon="check" onPress={save} />
          <Pressable onPress={() => nav.push({ name: 'onboarding', returning: true })} accessibilityRole="button" style={s.redo} hitSlop={8}>
            <MaterialCommunityIcons name="restart" size={16} color={C.link} />
            <Text style={s.redoText}>Redo the setup quiz</Text>
          </Pressable>
        </ScrollView>
      </KeyboardSafe>
      <toast.Toast bottom={24} />
    </SafeAreaView>
  );
}

function Field({ label, children, flex }: { label: string; children: React.ReactNode; flex?: boolean }) {
  return (
    <View style={[{ gap: 6 }, flex && { flex: 1 }]}>
      <Text style={s.fieldLabel} numberOfLines={1}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function Toggle({ icon, label, on, onPress, half, stacked }: { icon: string; label: string; on: boolean; onPress: () => void; half?: boolean; stacked?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      containerStyle={half ? s.half : { flex: 1 }}
      style={[s.toggle, stacked && s.toggleStacked, on && s.toggleOn]}
    >
      <MaterialCommunityIcons name={(on ? 'check-circle' : icon) as IconName} size={18} color={on ? C.accentInk : C.link} />
      <Text style={[s.toggleText, stacked && s.toggleTextStacked, on && { color: C.accentInk }]} numberOfLines={stacked ? 1 : 2} adjustsFontSizeToFit={stacked}>
        {label}
      </Text>
    </PressableScale>
  );
}

const s = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    header: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md },
    iconBtn: { width: 44, height: 44, borderRadius: R.md, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
    saveTop: { minHeight: 42, paddingHorizontal: 14 },
    content: { paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.md },
    card: { backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: S.lg, gap: S.md, ...SHADOW.sm },
    row: { flexDirection: 'row', gap: S.sm },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    fieldLabel: { color: C.muted, fontSize: 13, fontWeight: '800' },
    input: { backgroundColor: C.panel2, borderRadius: R.md, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 11, color: C.text, fontSize: 16, fontWeight: '700' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: S.sm },
    half: { width: '48.5%' },
    toggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.panel2, borderRadius: R.md, borderWidth: 1, borderColor: C.line, paddingHorizontal: 10, paddingVertical: 8, minHeight: 56 },
    toggleOn: { backgroundColor: C.accent, borderColor: C.accent },
    toggleStacked: { flexDirection: 'column', justifyContent: 'center', gap: 4, paddingVertical: 10 },
    toggleTextStacked: { flex: 0, textAlign: 'center' },
    toggleText: { flex: 1, color: C.text, fontSize: 13, lineHeight: 17, fontWeight: '800' },
    updateRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 2, borderColor: C.line, padding: S.md },
    updateRowOn: { borderColor: C.accent, backgroundColor: C.accentSoft },
    box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: C.panel3, alignItems: 'center', justifyContent: 'center' },
    boxOn: { backgroundColor: C.accent, borderColor: C.accent },
    updateTitle: { color: C.text, fontSize: 15, fontWeight: '900' },
    updateSub: { color: C.muted, fontSize: 13, marginTop: 1 },
    error: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.badSoft, borderRadius: R.md, padding: 10 },
    errorText: { flex: 1, color: C.badInk, fontSize: 13, fontWeight: '700' },
    redo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: S.sm },
    redoText: { color: C.link, fontSize: 14, fontWeight: '800' },
  }),
);
