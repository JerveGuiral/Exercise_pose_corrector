import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mascot } from '../components/Mascot';
import { Button, Caption, Card, FadeSlideIn } from '../components/ui';
import { computeBmi } from '../core/models';
import { useNav } from '../navigation';
import { C, SHADOW, tabular, themed } from '../theme';
import { Text } from '../components/Text';

type Unit = 'metric' | 'imperial';

export function BmiScreen() {
  const nav = useNav();
  const { profile, updateProfile } = nav;
  const [unit, setUnit] = useState<Unit>('metric');
  const [heightCm, setHeightCm] = useState(profile.heightCm);
  const [weightKg, setWeightKg] = useState(profile.weightKg);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setHeightCm(profile.heightCm);
    setWeightKg(profile.weightKg);
  }, [profile.heightCm, profile.weightKg]);

  const bmi = computeBmi(heightCm, weightKg);
  const bmiToneColor = !bmi ? C.muted : bmi.tone === 'good' ? C.good : bmi.tone === 'warn' ? C.warn : C.bad;
  const bmiToneBg = !bmi ? C.panel2 : bmi.tone === 'good' ? C.goodSoft : bmi.tone === 'warn' ? C.warnSoft : C.badSoft;

  // Healthy weight range (BMI 18.5..24.9)
  const m = heightCm / 100;
  const minHealthyKg = Math.round(18.5 * m * m);
  const maxHealthyKg = Math.round(24.9 * m * m);

  // Gauge marker position (clamped to BMI 14..36)
  const gaugePct = bmi ? Math.max(0, Math.min(100, ((bmi.value - 14) / (36 - 14)) * 100)) : 50;

  // Imperial display helpers
  const totalInches = Math.round(heightCm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  const weightLbs = Math.round(weightKg * 2.20462);

  const adjustHeight = (deltaCm: number) => {
    setSavedNotice(false);
    setHeightCm((h) => Math.max(110, Math.min(230, Math.round(h + deltaCm))));
  };

  const adjustWeight = (deltaKg: number) => {
    setSavedNotice(false);
    setWeightKg((w) => Math.max(30, Math.min(200, Math.round((w + deltaKg) * 10) / 10)));
  };

  const dirty = Math.abs(heightCm - profile.heightCm) > 0.2 || Math.abs(weightKg - profile.weightKg) > 0.2;

  const saveToProfile = () => {
    updateProfile({ ...profile, heightCm, weightKg: Math.round(weightKg) });
    setSavedNotice(true);
  };

  const tip = !bmi
    ? 'Adjust your height and weight to calculate BMI.'
    : bmi.tone === 'good'
      ? 'Great balance! Pair daily posture checks with strength reps.'
      : bmi.value < 18.5
        ? 'Focus on strength moves like squats and push-ups with steady nutrition.'
        : 'Consistent daily reps and posture breaks help build lean endurance.';

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={s.top}>
        <Pressable onPress={nav.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={s.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Pressable>
        <Text style={[s.title, { flex: 1 }]}>Body & BMI</Text>
        <View style={s.unitSwitch}>
          {(['metric', 'imperial'] as const).map((u) => {
            const on = unit === u;
            return (
              <Pressable
                key={u}
                onPress={() => setUnit(u)}
                style={[s.unitBtn, on && s.unitBtnOn]}
                accessibilityRole="radio"
                accessibilityLabel={u === 'metric' ? 'Metric units' : 'Imperial units'}
                accessibilityState={{ selected: on }}
              >
                <Text style={[s.unitText, on && { color: C.accentInk }]}>{u === 'metric' ? 'cm / kg' : 'ft / lbs'}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn delay={20}>
          <Card style={s.resultCard}>
            <View style={s.resultHead}>
              <View style={{ flex: 1, gap: 4 }}>
                <Caption icon="scale-bathroom">Body mass index</Caption>
                <Text style={[s.bmiValue, tabular, { color: bmiToneColor }]}>{bmi ? bmi.value.toFixed(1) : '–'}</Text>
                {bmi && (
                  <View style={[s.catPill, { backgroundColor: bmiToneBg }]}>
                    <Text style={[s.catText, { color: bmiToneColor }]}>{bmi.category}</Text>
                  </View>
                )}
              </View>
              <Mascot size={70} mood={bmi?.tone === 'good' ? 'proud' : 'happy'} theme={profile.avatar} />
            </View>

            {/* Visual 4-zone BMI spectrum */}
            <View style={s.gaugeWrap}>
              <View style={s.gaugeBar}>
                <View style={[s.seg, { flex: 4.5, backgroundColor: C.sky }]} />
                <View style={[s.seg, { flex: 6.5, backgroundColor: C.good }]} />
                <View style={[s.seg, { flex: 5, backgroundColor: C.warn }]} />
                <View style={[s.seg, { flex: 6, backgroundColor: C.bad }]} />
              </View>
              <View style={[s.needle, { left: `${gaugePct}%` }]} />
            </View>
            <View style={s.scaleLabels}>
              <Text style={s.scaleTxt}>14</Text>
              <Text style={s.scaleTxt}>18.5</Text>
              <Text style={s.scaleTxt}>25</Text>
              <Text style={s.scaleTxt}>30</Text>
              <Text style={s.scaleTxt}>36</Text>
            </View>

            <View style={s.rangeRow}>
              <MaterialCommunityIcons name="heart-pulse" size={18} color={C.link} />
              <Text style={s.rangeText}>
                Healthy range for your height:{' '}
                <Text style={{ fontWeight: '800', color: C.text }}>
                  {unit === 'metric' ? `${minHealthyKg}–${maxHealthyKg} kg` : `${Math.round(minHealthyKg * 2.20462)}–${Math.round(maxHealthyKg * 2.20462)} lbs`}
                </Text>
              </Text>
            </View>
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={90}>
          <View style={s.inputsRow}>
            <MeasureCard
              label="Height"
              icon="human-male-height"
              display={unit === 'metric' ? `${heightCm} cm` : `${feet}' ${inches}"`}
              onMinus={() => adjustHeight(unit === 'metric' ? -1 : -2.54)}
              onPlus={() => adjustHeight(unit === 'metric' ? 1 : 2.54)}
            />
            <MeasureCard
              label="Weight"
              icon="scale-bathroom"
              display={unit === 'metric' ? `${Math.round(weightKg)} kg` : `${weightLbs} lbs`}
              onMinus={() => adjustWeight(unit === 'metric' ? -1 : -0.4536)}
              onPlus={() => adjustWeight(unit === 'metric' ? 1 : 0.4536)}
            />
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={150}>
          <View style={{ gap: 14 }}>
            <Card style={s.tipCard}>
              <MaterialCommunityIcons name="lightbulb-outline" size={20} color={C.link} />
              <Text style={s.tipText}>{tip}</Text>
            </Card>

            <Button
              label={savedNotice ? 'Saved to Profile' : 'Save to Profile'}
              icon={savedNotice ? 'check' : 'content-save-outline'}
              variant={dirty ? 'primary' : 'outline'}
              onPress={saveToProfile}
            />
          </View>
        </FadeSlideIn>
      </ScrollView>

    </SafeAreaView>
  );
}

function MeasureCard({
  label,
  icon,
  display,
  onMinus,
  onPlus,
}: {
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  display: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <Card style={s.measureCard}>
      <View style={s.measureHead}>
        <MaterialCommunityIcons name={icon} size={18} color={C.link} />
        <Caption>{label}</Caption>
      </View>
      <Text style={[s.measureValue, tabular]}>{display}</Text>
      <View style={s.measureBtns}>
        <RepeatButton icon="minus" label={`Decrease ${label}`} onStep={onMinus} />
        <RepeatButton icon="plus" label={`Increase ${label}`} onStep={onPlus} />
      </View>
    </Card>
  );
}

/** Tap to step once, hold to keep stepping. */
function RepeatButton({ icon, label, onStep }: { icon: 'minus' | 'plus'; label: string; onStep: () => void }) {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const step = useRef(onStep);
  step.current = onStep;
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  return (
    <Pressable
      onPress={() => step.current()}
      onLongPress={() => {
        stop();
        timer.current = setInterval(() => step.current(), 80);
      }}
      onPressOut={stop}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Hold to change faster"
      style={({ pressed }) => [s.mBtn, pressed && { opacity: 0.7 }]}
    >
      <MaterialCommunityIcons name={icon} size={20} color={C.text} />
    </Pressable>
  );
}

const s = themed(() => StyleSheet.create({
  backBtn: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', marginRight: 10, ...SHADOW.sm },
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { color: C.text, fontSize: 22, fontWeight: '900' },
  unitSwitch: { flexDirection: 'row', backgroundColor: C.panel, borderRadius: 999, borderWidth: 1, borderColor: C.line, padding: 3, ...SHADOW.sm },
  unitBtn: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  unitBtnOn: { backgroundColor: C.accent },
  unitText: { color: C.muted, fontSize: 12, fontWeight: '700' },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  resultCard: { gap: 12, ...SHADOW.md },
  resultHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bmiValue: { fontSize: 44, fontWeight: '900', lineHeight: 48 },
  catPill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  catText: { fontSize: 12, fontWeight: '800' },
  gaugeWrap: { height: 18, justifyContent: 'center', marginTop: 4 },
  gaugeBar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 },
  seg: { height: '100%' },
  needle: { position: 'absolute', width: 6, height: 20, borderRadius: 3, backgroundColor: C.text, borderWidth: 1.5, borderColor: C.panel, marginLeft: -3, ...SHADOW.sm },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -6 },
  scaleTxt: { color: C.muted, fontSize: 11, fontWeight: '600' },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.panel2, borderRadius: 12, padding: 11 },
  rangeText: { flex: 1, color: C.muted, fontSize: 13 },
  inputsRow: { flexDirection: 'row', gap: 12 },
  measureCard: { flex: 1, alignItems: 'center', gap: 10 },
  measureHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  measureValue: { color: C.text, fontSize: 24, fontWeight: '900' },
  measureBtns: { flexDirection: 'row', gap: 10, width: '100%' },
  mBtn: { flex: 1, height: 42, borderRadius: 12, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
  tipCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accentSoft, borderColor: 'transparent' },
  tipText: { flex: 1, color: C.text, fontSize: 13, lineHeight: 19, fontWeight: '600' },
}));
