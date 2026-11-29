import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '../components/BottomNav';
import { Mascot } from '../components/Mascot';
import { Button, Caption, Card, FadeSlideIn, StatTile } from '../components/ui';
import { exerciseById } from '../core/exercises';
import { type AvatarStyle, type FitnessGoal, type SessionRecord, type UserProfile, computeBmi } from '../core/models';
import { useNav } from '../navigation';
import { loadHistory } from '../services/storage';
import { C, SHADOW, scoreColor } from '../theme';

const GOALS: ReadonlyArray<{ id: FitnessGoal; label: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }> = [
  { id: 'posture', label: 'Improve Posture', icon: 'human-handsup' },
  { id: 'strength', label: 'Build Strength', icon: 'dumbbell' },
  { id: 'active', label: 'Stay Active', icon: 'run' },
  { id: 'flexibility', label: 'Mobility & Core', icon: 'yoga' },
];

const AVATARS: ReadonlyArray<{ id: AvatarStyle; label: string; swatch: string }> = [
  { id: 'teal', label: 'Mint', swatch: '#14B8A6' },
  { id: 'coral', label: 'Coral', swatch: '#FB7185' },
  { id: 'sky', label: 'Sky', swatch: '#38BDF8' },
  { id: 'amber', label: 'Sunny', swatch: '#F59E0B' },
];

export function ProfileScreen() {
  const nav = useNav();
  const { profile, updateProfile } = nav;
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    loadHistory().then(setHistory);
  }, [nav.route]);

  const bmi = computeBmi(profile.heightCm, profile.weightKg);
  const totalReps = history.filter((r) => exerciseById(r.exerciseId).kind === 'reps').reduce((a, r) => a + r.amount, 0);
  const scores = history.map((r) => r.score).filter((x): x is number => x != null);
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const goalInfo = GOALS.find((g) => g.id === profile.goal) ?? GOALS[0];

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={s.top}>
        <Text style={s.title}>Profile</Text>
        <Button label="Edit" icon="pencil-outline" variant="outline" onPress={() => setEditing(true)} style={s.editBtn} />
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn delay={20}>
          <Card style={s.profileCard}>
            <Mascot size={82} mood="happy" theme={profile.avatar} />
            <Text style={s.name}>{profile.name || 'Posture Pal User'}</Text>
            <View style={s.goalPill}>
              <MaterialCommunityIcons name={goalInfo.icon} size={15} color={C.accent} />
              <Text style={s.goalText}>{goalInfo.label}</Text>
            </View>
            <View style={s.metaRow}>
              <MetaBadge icon="human-male-height" text={`${profile.heightCm} cm`} />
              <MetaBadge icon="scale-bathroom" text={`${profile.weightKg} kg`} />
              {profile.age != null && <MetaBadge icon="cake-variant-outline" text={`${profile.age} yrs`} />}
            </View>
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={80}>
          <View style={s.statRow}>
            <StatTile label="BMI" value={bmi ? bmi.value.toFixed(1) : '–'} color={bmi?.tone === 'good' ? C.good : bmi?.tone === 'warn' ? C.warn : C.text} />
            <StatTile label="Sessions" value={String(history.length)} />
            <StatTile label="Avg form" value={avgScore == null ? '–' : String(avgScore)} color={scoreColor(avgScore)} />
          </View>
        </FadeSlideIn>

        <FadeSlideIn delay={140}>
          <Card style={s.summaryCard}>
            <View style={s.summaryRow}>
              <View style={s.summaryIcon}>
                <MaterialCommunityIcons name="arm-flex-outline" size={22} color={C.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.summaryLabel}>Lifetime reps completed</Text>
                <Text style={s.summarySub}>Tracked privately on this device</Text>
              </View>
              <Text style={s.summaryNum}>{totalReps}</Text>
            </View>
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={190}>
          <Button label="View Recent Sessions" icon="history" variant="outline" onPress={() => nav.switchTab('history')} />
        </FadeSlideIn>
      </ScrollView>

      <EditProfileModal visible={editing} profile={profile} onClose={() => setEditing(false)} onSave={(next) => { updateProfile(next); setEditing(false); }} />

      <BottomNav active="profile" />
    </SafeAreaView>
  );
}

function MetaBadge({ icon, text }: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; text: string }) {
  return (
    <View style={s.metaBadge}>
      <MaterialCommunityIcons name={icon} size={14} color={C.muted} />
      <Text style={s.metaText}>{text}</Text>
    </View>
  );
}

function EditProfileModal({
  visible,
  profile,
  onClose,
  onSave,
}: {
  visible: boolean;
  profile: UserProfile;
  onClose: () => void;
  onSave: (p: UserProfile) => void;
}) {
  const [name, setName] = useState(profile.name);
  const [age, setAge] = useState(profile.age == null ? '' : String(profile.age));
  const [height, setHeight] = useState(String(profile.heightCm));
  const [weight, setWeight] = useState(String(profile.weightKg));
  const [goal, setGoal] = useState<FitnessGoal>(profile.goal);
  const [avatar, setAvatar] = useState<AvatarStyle>(profile.avatar);

  useEffect(() => {
    if (visible) {
      setName(profile.name);
      setAge(profile.age == null ? '' : String(profile.age));
      setHeight(String(profile.heightCm));
      setWeight(String(profile.weightKg));
      setGoal(profile.goal);
      setAvatar(profile.avatar);
    }
  }, [visible, profile]);

  const handleSave = () => {
    const parsedAge = parseInt(age, 10);
    const parsedH = parseInt(height, 10);
    const parsedW = parseInt(weight, 10);
    onSave({
      name: name.trim() || 'Alex',
      age: Number.isFinite(parsedAge) && parsedAge > 5 && parsedAge < 120 ? parsedAge : null,
      heightCm: Number.isFinite(parsedH) ? Math.max(110, Math.min(230, parsedH)) : profile.heightCm,
      weightKg: Number.isFinite(parsedW) ? Math.max(30, Math.min(200, parsedW)) : profile.weightKg,
      goal,
      avatar,
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} />
        <SafeAreaView edges={['bottom']} style={s.sheet}>
          <View style={s.grabber} />
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Edit Profile</Text>
            <Pressable onPress={onClose} hitSlop={10} style={s.closeBtn} accessibilityLabel="Close">
              <MaterialCommunityIcons name="close" size={20} color={C.muted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
            <View style={s.avatarPreview}>
              <Mascot size={72} mood="happy" theme={avatar} />
              <View style={s.swatchRow}>
                {AVATARS.map((a) => {
                  const on = avatar === a.id;
                  return (
                    <Pressable key={a.id} onPress={() => setAvatar(a.id)} style={[s.swatchBtn, on && s.swatchBtnOn]}>
                      <View style={[s.swatchDot, { backgroundColor: a.swatch }]} />
                      <Text style={[s.swatchTxt, on && { color: C.text }]}>{a.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Caption>Name</Caption>
              <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={C.muted} style={s.input} maxLength={24} />
            </View>

            <View style={s.row3}>
              <View style={{ flex: 1, gap: 6 }}>
                <Caption>Age</Caption>
                <TextInput value={age} onChangeText={setAge} keyboardType="number-pad" placeholder="–" placeholderTextColor={C.muted} style={s.input} maxLength={3} />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Caption>Height (cm)</Caption>
                <TextInput value={height} onChangeText={setHeight} keyboardType="number-pad" placeholder="170" placeholderTextColor={C.muted} style={s.input} maxLength={3} />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Caption>Weight (kg)</Caption>
                <TextInput value={weight} onChangeText={setWeight} keyboardType="number-pad" placeholder="65" placeholderTextColor={C.muted} style={s.input} maxLength={3} />
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Caption>Primary goal</Caption>
              <View style={s.goalGrid}>
                {GOALS.map((g) => {
                  const on = goal === g.id;
                  return (
                    <Pressable key={g.id} onPress={() => setGoal(g.id)} style={[s.goalOption, on && s.goalOptionOn]}>
                      <MaterialCommunityIcons name={g.icon} size={17} color={on ? C.accentInk : C.accent} />
                      <Text style={[s.goalOptionTxt, on && { color: C.accentInk }]}>{g.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <View style={s.sheetFooter}>
            <Button label="Cancel" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button label="Save changes" icon="check" onPress={handleSave} style={{ flex: 1.4 }} />
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { color: C.text, fontSize: 22, fontWeight: '900' },
  editBtn: { minHeight: 40, paddingHorizontal: 14, borderRadius: 12 },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  profileCard: { alignItems: 'center', gap: 10, paddingVertical: 20, ...SHADOW.md },
  name: { color: C.text, fontSize: 22, fontWeight: '900' },
  goalPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accentSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  goalText: { color: C.accent, fontSize: 12, fontWeight: '800' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  metaBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.panel2, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  metaText: { color: C.text, fontSize: 13, fontWeight: '700' },
  statRow: { flexDirection: 'row', gap: 10 },
  summaryCard: { padding: 14, ...SHADOW.md },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  summaryLabel: { color: C.text, fontSize: 15, fontWeight: '700' },
  summarySub: { color: C.muted, fontSize: 12, marginTop: 1 },
  summaryNum: { color: C.accent, fontSize: 24, fontWeight: '900' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { backgroundColor: C.panel, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18, ...SHADOW.lg },
  grabber: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: C.line, marginBottom: 14 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sheetTitle: { color: C.text, fontSize: 20, fontWeight: '900' },
  closeBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  avatarPreview: { alignItems: 'center', gap: 10, backgroundColor: C.panel2, borderRadius: 16, padding: 12 },
  swatchRow: { flexDirection: 'row', gap: 8 },
  swatchBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.panel, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingHorizontal: 10, paddingVertical: 6 },
  swatchBtnOn: { borderColor: C.accent, backgroundColor: C.accentSoft },
  swatchDot: { width: 12, height: 12, borderRadius: 6 },
  swatchTxt: { color: C.muted, fontSize: 12, fontWeight: '700' },
  input: { backgroundColor: C.panel2, borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 10, color: C.text, fontSize: 15, fontWeight: '700' },
  row3: { flexDirection: 'row', gap: 10 },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goalOption: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel2, borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 9 },
  goalOptionOn: { backgroundColor: C.accent, borderColor: C.accent },
  goalOptionTxt: { color: C.text, fontSize: 13, fontWeight: '700' },
  sheetFooter: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
