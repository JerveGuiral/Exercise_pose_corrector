import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Caption, Card, Chip, ConfirmModal, FadeSlideIn, Header, Stepper } from '../components/ui';
import { DEFAULT_SETTINGS, type WorkoutSettings } from '../core/models';
import { POSTURE_INTERVALS, type ReminderPrefs, daysLabel, postureDays } from '../core/reminderPlan';
import { useNav } from '../navigation';
import { TALK_HINT, TALK_LABEL, TALK_LEVELS } from '../core/talk';
import { VOICE_HELP } from '../core/voice';
import { applyReminders, requestPermission } from '../services/reminders';
import { requestVoicePermission } from '../services/voice';
import { loadHistory } from '../services/storage';

const hourLabel = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`;
const timeLabel = (h: number, m: number) => `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
import { C, themed } from '../theme';
import { Text } from '../components/Text';

/** Posture nudge day chips, Monday first (1 = Sunday … 7 = Saturday). */
const DAY_CHIPS = [
  { id: 2, label: 'M', name: 'Monday' },
  { id: 3, label: 'T', name: 'Tuesday' },
  { id: 4, label: 'W', name: 'Wednesday' },
  { id: 5, label: 'T', name: 'Thursday' },
  { id: 6, label: 'F', name: 'Friday' },
  { id: 7, label: 'S', name: 'Saturday' },
  { id: 1, label: 'S', name: 'Sunday' },
];

export function SettingsScreen() {
  const nav = useNav();
  const s = nav.settings;
  const set = (patch: Partial<WorkoutSettings>) => nav.updateSettings({ ...s, ...patch });
  const [confirmReset, setConfirmReset] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [voiceBlocked, setVoiceBlocked] = useState(false);
  const applyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const r = nav.reminders;

  /** Saves reminder choices and reschedules. Asks for notification permission when something is switched on. */
  const setReminders = useCallback(
    async (patch: Partial<ReminderPrefs>) => {
      const next = { ...nav.reminders, ...patch };
      const turningOn = (patch.daily || patch.posture || patch.streakSaver) === true;
      if (turningOn) {
        const ok = await requestPermission().catch(() => false);
        setBlocked(!ok);
        if (!ok) return;
      }
      nav.updateReminders(next);
      // Debounce: holding a stepper fires many changes; reschedule once it settles.
      if (applyTimer.current) clearTimeout(applyTimer.current);
      applyTimer.current = setTimeout(() => {
        loadHistory()
          .then((h) => applyReminders(next, h))
          .catch(() => {});
      }, 700);
    },
    [nav],
  );

  return (
    <SafeAreaView style={st.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header title="Settings" onBack={nav.back} />

      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn delay={0}>
          <View style={{ gap: 8 }}>
            <Caption icon="calendar-heart">Habit</Caption>
            <Card style={st.group}>
              <StepRow
                icon="calendar-check"
                label="Active days per week"
                value={nav.profile.weeklyGoal}
                min={1}
                max={7}
                onChange={(v) => nav.updateProfile({ ...nav.profile, weeklyGoal: v })}
              />
            </Card>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={40}>
          <View style={{ gap: 8 }}>
            <Caption icon="bell-ring-outline">Reminders</Caption>
            {blocked && (
              <View style={st.blocked} accessibilityLiveRegion="polite">
                <MaterialCommunityIcons name="bell-off-outline" size={18} color={C.badInk} />
                <Text style={st.blockedText}>Notifications are blocked. Allow them for this app in your phone's settings.</Text>
              </View>
            )}
            <Card style={st.group}>
              <Toggle icon="dumbbell" label="Daily workout reminder" hint={r.daily ? `Every day at ${timeLabel(r.dailyHour, r.dailyMinute)}` : 'Off'} value={r.daily} onChange={(v) => setReminders({ daily: v })} />
              {r.daily && (
                <View style={st.sub}>
                  <Text style={[st.label, { flex: 1 }]}>Time</Text>
                  <Stepper
                    label="Reminder time"
                    value={r.dailyHour * 60 + r.dailyMinute}
                    min={5 * 60}
                    max={23 * 60}
                    step={30}
                    format={(v) => timeLabel(Math.floor(v / 60), v % 60)}
                    onChange={(v) => setReminders({ dailyHour: Math.floor(v / 60), dailyMinute: v % 60 })}
                  />
                </View>
              )}
              <View style={st.divider} />
              <Toggle
                icon="human-handsup"
                label="Posture nudges"
                hint={r.posture ? `${daysLabel(postureDays(r))}, every ${r.postureEveryMin} min, ${hourLabel(r.postureStartHour)} to ${hourLabel(r.postureEndHour)}. Tap one for a 10-second check.` : 'Off'}
                value={r.posture}
                onChange={(v) => setReminders({ posture: v })}
              />
              {r.posture && (
                <View style={{ gap: 6, paddingBottom: 8 }}>
                  <View style={st.chipRow}>
                    {DAY_CHIPS.map((d) => {
                      const days = postureDays(r);
                      const on = days.includes(d.id);
                      return (
                        <Chip
                          key={d.id}
                          label={d.label}
                          selected={on}
                          onPress={() => {
                            const next = on ? days.filter((x) => x !== d.id) : [...days, d.id];
                            if (next.length) setReminders({ postureDays: next });
                          }}
                          accessibilityLabel={`${d.name}: ${on ? 'on' : 'off'}`}
                        />
                      );
                    })}
                  </View>
                  <View style={st.chipRow}>
                    {POSTURE_INTERVALS.map((m) => (
                      <Chip key={m} label={`${m} min`} selected={r.postureEveryMin === m} onPress={() => setReminders({ postureEveryMin: m })} accessibilityLabel={`Every ${m} minutes`} />
                    ))}
                  </View>
                  <View style={st.sub}>
                    <Text style={[st.label, { flex: 1 }]}>From</Text>
                    <Stepper label="Start hour" value={r.postureStartHour} min={5} max={r.postureEndHour - 1} format={hourLabel} onChange={(v) => setReminders({ postureStartHour: v })} />
                  </View>
                  <View style={st.sub}>
                    <Text style={[st.label, { flex: 1 }]}>Until</Text>
                    <Stepper label="End hour" value={r.postureEndHour} min={r.postureStartHour + 1} max={23} format={hourLabel} onChange={(v) => setReminders({ postureEndHour: v })} />
                  </View>
                </View>
              )}
              <View style={st.divider} />
              <Toggle icon="fire" label="Streak saver" hint="8 pm nudge only if you haven't trained yet" value={r.streakSaver} onChange={(v) => setReminders({ streakSaver: v })} />
            </Card>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={80}>
          <View style={{ gap: 8 }}>
            <Caption icon="bullseye-arrow">Default targets</Caption>
            <Text style={st.note}>Used unless you set a target for one exercise (tap an exercise on Today).</Text>
            <Card style={st.group}>
              <StepRow icon="repeat" label="Reps per set" value={s.targetReps} min={1} max={100} onChange={(v) => set({ targetReps: v })} />
              <View style={st.divider} />
              <StepRow icon="timer-outline" label="Plank hold (sec)" value={s.holdSeconds} min={5} max={600} step={5} onChange={(v) => set({ holdSeconds: v })} />
              <View style={st.divider} />
              <StepRow icon="layers-outline" label="Sets" value={s.sets} min={1} max={10} onChange={(v) => set({ sets: v })} />
              <View style={st.divider} />
              <StepRow icon="coffee-outline" label="Rest (sec)" value={s.restSeconds} min={0} max={300} step={15} onChange={(v) => set({ restSeconds: v })} />
              <View style={st.divider} />
              <StepRow icon="monitor-eye" label="Posture session (min)" value={s.monitorMinutes} min={1} max={120} step={5} onChange={(v) => set({ monitorMinutes: v })} />
            </Card>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={70}>
          <View style={{ gap: 8 }}>
            <Caption icon="palette-outline">Appearance & accessibility</Caption>
            <Card style={[st.group, { gap: 10, paddingVertical: 12 }]}>
              <Text style={st.label}>Theme</Text>
              <View style={st.chipRow0}>
                <Chip label="System" icon="cellphone" selected={(s.theme ?? 'system') === 'system'} onPress={() => set({ theme: 'system' })} accessibilityLabel="Theme: follow the phone" />
                <Chip label="Light" icon="white-balance-sunny" selected={s.theme === 'light'} onPress={() => set({ theme: 'light' })} accessibilityLabel="Theme: light" />
                <Chip label="Dark" icon="weather-night" selected={s.theme === 'dark'} onPress={() => set({ theme: 'dark' })} accessibilityLabel="Theme: dark" />
              </View>
              <View style={st.divider} />
              <Text style={st.label}>Reduce motion</Text>
              <Text style={st.hint}>Calms Pip's animations, confetti and slide-ins.</Text>
              <View style={st.chipRow0}>
                <Chip label="System" icon="cellphone" selected={(s.reduceMotion ?? 'system') === 'system'} onPress={() => set({ reduceMotion: 'system' })} accessibilityLabel="Reduce motion: follow the phone" />
                <Chip label="On" icon="motion-pause-outline" selected={s.reduceMotion === 'on'} onPress={() => set({ reduceMotion: 'on' })} accessibilityLabel="Reduce motion: on" />
                <Chip label="Off" icon="motion-play-outline" selected={s.reduceMotion === 'off'} onPress={() => set({ reduceMotion: 'off' })} accessibilityLabel="Reduce motion: off" />
              </View>
            </Card>
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={90}>
          <View style={{ gap: 8 }}>
            <Caption icon="account-voice">Coaching</Caption>
            <Card style={st.group}>
              <Toggle icon="volume-high" label="Voice coaching" hint="Speaks rep counts & corrections" value={s.voice} onChange={(v) => set({ voice: v })} />
              <View style={st.divider} />
              <View style={{ gap: 8, paddingVertical: 10 }}>
                <Text style={st.label}>How much Pip talks</Text>
                <Text style={st.hint}>{TALK_HINT[s.coachTalk ?? 'normal']}</Text>
                <View style={st.chipRow0}>
                  {TALK_LEVELS.map((l) => (
                    <Chip
                      key={l}
                      label={TALK_LABEL[l]}
                      icon={l === 'quiet' ? 'volume-low' : l === 'normal' ? 'volume-medium' : 'volume-high'}
                      selected={(s.coachTalk ?? 'normal') === l}
                      onPress={() => set({ coachTalk: l })}
                      accessibilityLabel={`Pip talks: ${TALK_LABEL[l]}. ${TALK_HINT[l]}`}
                    />
                  ))}
                </View>
              </View>
              <View style={st.divider} />
              <Toggle icon="vibrate" label="Vibration" hint="Pulse on clean & faulty reps" value={s.haptics} onChange={(v) => set({ haptics: v })} />
              <View style={st.divider} />
              <Toggle icon="angle-acute" label="Joint angles" hint="Show degree badges on camera" value={s.showAngles} onChange={(v) => set({ showAngles: v })} />
              <View style={st.divider} />
              <Toggle icon="human-handsup" label="Hands-up control" hint="Raise both hands for 1 second to start or pause" value={s.gestures} onChange={(v) => set({ gestures: v })} />
              <View style={st.divider} />
              <Toggle
                icon="microphone-outline"
                label="Voice commands"
                hint={s.voiceCommands ? 'Listening only during workouts' : 'Say "start", "pause" or "how am I doing?"'}
                value={!!s.voiceCommands}
                onChange={async (v) => {
                  if (!v) return set({ voiceCommands: false });
                  const ok = await requestVoicePermission();
                  setVoiceBlocked(!ok);
                  if (ok) set({ voiceCommands: true });
                }}
              />
              {s.voiceCommands && <Text style={[st.hint, { paddingLeft: 44, paddingBottom: 8 }]}>You can say: {VOICE_HELP.join(', ')}. Pip ignores his own voice and normal conversation.</Text>}
              {voiceBlocked && <Text style={[st.hint, { paddingLeft: 44, paddingBottom: 8, color: C.badInk }]}>Microphone access is off. Allow it for Pip Coach in your phone settings to use voice commands.</Text>}
              <View style={st.divider} />
              <Toggle icon="play-circle-outline" label="Auto-start" hint="Starts when you're in position and still" value={s.autoStart} onChange={(v) => set({ autoStart: v })} />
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

    </SafeAreaView>
  );
}

function StepRow(props: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <View style={st.item}>
      <View style={st.itemIcon}>
        <MaterialCommunityIcons name={props.icon} size={18} color={C.link} />
      </View>
      <Text style={[st.label, { flex: 1 }]}>{props.label}</Text>
      <Stepper label={props.label} value={props.value} min={props.min} max={props.max} step={props.step} onChange={props.onChange} />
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
        <MaterialCommunityIcons name={props.icon} size={18} color={C.link} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={st.label}>{props.label}</Text>
        {props.hint && <Text style={st.hint}>{props.hint}</Text>}
      </View>
      <Switch accessibilityLabel={props.label} accessibilityHint={props.hint} value={props.value} onValueChange={props.onChange} trackColor={{ true: C.accent, false: C.panel3 }} thumbColor="#fff" />
    </View>
  );
}

const st = themed(() => StyleSheet.create({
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
  sub: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingLeft: 44 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 44 },
  blocked: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.badSoft, borderRadius: 12, padding: 10 },
  blockedText: { flex: 1, color: C.badInk, fontSize: 13, fontWeight: '700' },
  chipRow0: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { color: C.muted, fontSize: 13, lineHeight: 19, paddingHorizontal: 4 },
}));
