import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '../components/BottomNav';
import { Button, Caption, Card, ConfirmModal, FadeSlideIn } from '../components/ui';
import { DEFAULT_SETTINGS, type WorkoutSettings } from '../core/models';
import { useNav } from '../navigation';
import { C, SHADOW, tabular } from '../theme';

export function SettingsScreen() {
  const nav = useNav();
  const s = nav.settings;
  const set = (patch: Partial<WorkoutSettings>) => nav.updateSettings({ ...s, ...patch });
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <SafeAreaView style={st.screen} edges={['top', 'left', 'right']}>
      <View style={st.top}>
        <Text style={st.title}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn delay={20}>
          <View style={{ gap: 8 }}>
            <Caption>Workout targets</Caption>
            <Card style={st.group}>
              <Stepper icon="repeat" label="Reps per set" value={s.targetReps} min={1} max={100} onChange={(v) => set({ targetReps: v })} />
              <View style={st.divider} />
              <Stepper icon="timer-outline" label="Plank hold (sec)" value={s.holdSeconds} min={5} max={600} step={5} onChange={(v) => set({ holdSeconds: v })} />
              <View style={st.divider} />
              <Stepper icon="layers-outline" label="Sets" value={s.sets} min={1} max={10} onChange={(v) => set({ sets: v })} />
              <View style={st.divider} />
              <Stepper icon="coffee-outline" label="Rest (sec)" value={s.restSeconds} min={0} max={300} step={15} onChange={(v) => set({ restSeconds: v })} />
              <View style={st.divider} />
              <Stepper icon="monitor-eye" label="Posture session (min)" value={s.monitorMinutes} min={1} max={120} step={5} onChange={(v) => set({ monitorMinutes: v })} />
            </Card>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={90}>
          <View style={{ gap: 8 }}>
            <Caption>Coaching</Caption>
            <Card style={st.group}>
              <Toggle icon="volume-high" label="Voice coaching" hint="Speaks rep counts & corrections" value={s.voice} onChange={(v) => set({ voice: v })} />
              <View style={st.divider} />
              <Toggle icon="vibrate" label="Vibration" hint="Pulse on clean & faulty reps" value={s.haptics} onChange={(v) => set({ haptics: v })} />
              <View style={st.divider} />
              <Toggle icon="angle-acute" label="Joint angles" hint="Show degree badges on camera" value={s.showAngles} onChange={(v) => set({ showAngles: v })} />
            </Card>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={150}>
          <View style={{ gap: 10 }}>
            <Text style={st.note}>All tracking runs locally on your phone. No video is uploaded or saved.</Text>
            <Button label="Reset to defaults" icon="restore" variant="outline" onPress={() => setConfirmReset(true)} />
          </View>
        </FadeSlideIn>
      </ScrollView>

      <ConfirmModal
        visible={confirmReset}
        icon="restore"
        title="Reset settings?"
        message="Restore default workout targets and coaching preferences."
        onClose={() => setConfirmReset(false)}
        actions={[
          { label: 'Cancel', variant: 'outline', onPress: () => setConfirmReset(false) },
          {
            label: 'Reset',
            variant: 'danger',
            onPress: () => {
              nav.updateSettings({ ...DEFAULT_SETTINGS });
              setConfirmReset(false);
            },
          },
        ]}
      />

      <BottomNav active="settings" />
    </SafeAreaView>
  );
}

function Stepper(props: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const step = props.step ?? 1;
  const dec = props.value - step >= props.min;
  const inc = props.value + step <= props.max;
  return (
    <View style={st.item}>
      <View style={st.itemIcon}>
        <MaterialCommunityIcons name={props.icon} size={18} color={C.accent} />
      </View>
      <Text style={[st.label, { flex: 1 }]}>{props.label}</Text>
      <Pressable
        disabled={!dec}
        onPress={() => props.onChange(props.value - step)}
        hitSlop={8}
        accessibilityLabel={`Decrease ${props.label}`}
        style={({ pressed }) => [st.stepBtn, !dec && st.stepBtnOff, pressed && dec && { opacity: 0.7 }]}
      >
        <MaterialCommunityIcons name="minus" size={18} color={dec ? C.text : C.muted} />
      </Pressable>
      <Text style={[st.value, tabular]}>{props.value}</Text>
      <Pressable
        disabled={!inc}
        onPress={() => props.onChange(props.value + step)}
        hitSlop={8}
        accessibilityLabel={`Increase ${props.label}`}
        style={({ pressed }) => [st.stepBtn, !inc && st.stepBtnOff, pressed && inc && { opacity: 0.7 }]}
      >
        <MaterialCommunityIcons name="plus" size={18} color={inc ? C.text : C.muted} />
      </Pressable>
    </View>
  );
}

function Toggle(props: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={st.item}>
      <View style={st.itemIcon}>
        <MaterialCommunityIcons name={props.icon} size={18} color={C.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={st.label}>{props.label}</Text>
        {props.hint && <Text style={st.hint}>{props.hint}</Text>}
      </View>
      <Switch value={props.value} onValueChange={props.onChange} trackColor={{ true: C.accent, false: C.panel3 }} thumbColor="#fff" />
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { paddingHorizontal: 16, paddingVertical: 12 },
  title: { color: C.text, fontSize: 22, fontWeight: '900' },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  group: { paddingVertical: 4, marginBottom: 8 },
  divider: { height: 1, backgroundColor: C.line },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  itemIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  label: { color: C.text, fontSize: 15, fontWeight: '600' },
  hint: { color: C.muted, fontSize: 12, marginTop: 1 },
  stepBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...SHADOW.sm },
  stepBtnOff: { opacity: 0.35 },
  value: { width: 40, textAlign: 'center', color: C.text, fontSize: 16, fontWeight: '800' },
  note: { color: C.muted, fontSize: 13, lineHeight: 19, paddingHorizontal: 4 },
});
