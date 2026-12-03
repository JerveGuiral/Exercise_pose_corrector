import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { FeedbackSheet } from '../components/FeedbackSheet';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mascot } from '../components/Mascot';
import { Button, Caption, Card, FadeSlideIn, GradientCard, StatTile } from '../components/ui';
import { badgeStats } from '../core/habits';
import { GOAL_OPTIONS, LEVEL_OPTIONS, prefsFromProfile } from '../core/personalize';
import { GIFTS, currentTitle, earned, triggerLabel } from '../core/rewards';
import { levelFor, totalXp } from '../core/xp';
import { useClaimedGifts } from '../services/gifts';
import { exerciseById } from '../core/exercises';
import { type SessionRecord, computeBmi } from '../core/models';
import { useNav } from '../navigation';
import { useUser } from '../services/cloud';
import { loadHistory } from '../services/storage';
import { C, SHADOW, scoreColor, themed } from '../theme';
import { Text } from '../components/Text';

export function ProfileScreen() {
  const nav = useNav();
  const { profile } = nav;
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const user = useUser();

  useEffect(() => {
    loadHistory().then(setHistory);
  }, [nav.route]);

  const bmi = computeBmi(profile.heightCm, profile.weightKg);
  const totalReps = history.filter((r) => exerciseById(r.exerciseId).kind === 'reps').reduce((a, r) => a + r.amount, 0);
  const scores = history.map((r) => r.score).filter((x): x is number => x != null);
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const prefs = prefsFromProfile(profile);
  const claimed = useClaimedGifts();
  const title = currentTitle(claimed);
  const lvl = levelFor(totalXp(history));
  const best = badgeStats(history).bestStreak;
  const nextGift = GIFTS.filter((g) => !claimed.includes(g.id) && !earned(g, lvl.level, best)).sort((a, b) => (a.trigger.kind === 'level' ? a.trigger.n * 3 : a.trigger.n) - (b.trigger.kind === 'level' ? b.trigger.n * 3 : b.trigger.n))[0];

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={s.top}>
        <Text style={s.title}>Profile</Text>
        <Button label="Edit" icon="pencil-outline" variant="outline" onPress={() => nav.push({ name: 'editProfile' })} style={s.editBtn} />
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <FadeSlideIn delay={20}>
          <GradientCard from={C.pipFrom} to={C.pipTo} style={s.profileCard}>
            <Pressable onPress={() => nav.push({ name: 'wardrobe' })} accessibilityRole="button" accessibilityLabel="Dress up Pip" style={{ alignItems: 'center' }}>
              <Mascot size={92} mood="happy" theme={profile.avatar} />
              <View style={s.dressBadge}>
                <MaterialCommunityIcons name="hanger" size={14} color={C.accentInk} />
              </View>
            </Pressable>
            <Text style={s.name}>{profile.name.trim() || 'Add your name'}</Text>
            {title && (
              <View style={s.titlePill}>
                <MaterialCommunityIcons name="medal" size={14} color={C.xpOn} />
                <Text style={s.titleText}>{title}</Text>
              </View>
            )}
            <View style={s.goalWrap}>
              {prefs.goals.map((g) => {
                const o = GOAL_OPTIONS.find((x) => x.id === g)!;
                return (
                  <View key={g} style={s.goalPill}>
                    <MaterialCommunityIcons name={o.icon as React.ComponentProps<typeof MaterialCommunityIcons>['name']} size={14} color={C.link} />
                    <Text style={s.goalText}>{o.title}</Text>
                  </View>
                );
              })}
            </View>
            <View style={s.metaRow}>
              <MetaBadge icon="human-male-height" text={`${profile.heightCm} cm`} />
              <MetaBadge icon="scale-bathroom" text={`${profile.weightKg} kg`} />
              {profile.age != null && <MetaBadge icon="cake-variant-outline" text={`${profile.age} yrs`} />}
            </View>
            <Button label="Edit profile" icon="account-edit-outline" onPress={() => nav.push({ name: 'editProfile' })} style={s.editBig} />
          </GradientCard>
        </FadeSlideIn>

        <FadeSlideIn delay={40}>
          <Card style={s.giftCard}>
            <View style={s.giftIcon}>
              <MaterialCommunityIcons name="gift" size={26} color={C.accentInk} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.giftTitle}>
                Gifts opened · {claimed.length}/{GIFTS.length}
              </Text>
              <Text style={s.giftSub}>{nextGift ? `Next: ${nextGift.name} at ${triggerLabel(nextGift.trigger)}` : 'You’ve collected every gift. Legend!'}</Text>
              <View style={s.giftBar}>
                <View style={[s.giftFill, { width: `${Math.max(4, Math.round((claimed.length / GIFTS.length) * 100))}%` }]} />
              </View>
            </View>
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={50}>
          <Card style={s.prefsCard}>
            <View style={s.prefsHead}>
              <Caption icon="tune-variant">How Pip trains you</Caption>
              <Pressable onPress={() => nav.push({ name: 'editProfile' })} hitSlop={10} accessibilityRole="button" accessibilityLabel="Change training preferences">
                <Text style={s.prefsEdit}>Change</Text>
              </Pressable>
            </View>
            <View style={s.prefsGrid}>
              <PrefItem icon="speedometer" label="Level" value={LEVEL_OPTIONS[prefs.level - 1].title} />
              <PrefItem icon="clock-outline" label="Per session" value={`${prefs.minutes} min`} />
              <PrefItem icon="calendar-check" label="Per week" value={`${prefs.days} days`} />
              <PrefItem icon="shield-check-outline" label="Go easy on" value={prefs.avoid.length ? prefs.avoid.map((a) => a[0].toUpperCase() + a.slice(1)).join(', ') : 'Nothing'} />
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
                <MaterialCommunityIcons name="arm-flex-outline" size={22} color={C.link} />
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
          <Card style={s.menu}>
            <MenuRow icon="scale-bathroom" label="Body & BMI" hint={bmi ? `${bmi.value.toFixed(1)} · ${bmi.category}` : 'Add height & weight'} onPress={() => nav.push({ name: 'bmi' })} />
            <View style={s.divider} />
            <MenuRow icon="chart-line" label="Progress & history" hint={`${history.length} sessions saved`} onPress={() => nav.switchTab('history')} />
            <View style={s.divider} />
            <MenuRow icon="cog-outline" label="Settings" hint="Targets, reminders, hands-free" onPress={() => nav.push({ name: 'settings' })} />
            <View style={s.divider} />
            <MenuRow icon="hanger" label="Pip’s wardrobe" hint="Change Pip’s skin and outfit" onPress={() => nav.push({ name: 'wardrobe' })} />
            <View style={s.divider} />
            <MenuRow icon="movie-open-play-outline" label="Watch the intro again" hint="And redo the setup quiz if you like" onPress={() => nav.push({ name: 'onboarding', returning: true })} />
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={230}>
          <Card style={s.menu}>
            <MenuRow icon="trophy-outline" label="Friends & challenges" hint="Weekly clean-rep leaderboards" onPress={() => nav.push({ name: 'challenges' })} />
            <View style={s.divider} />
            <MenuRow
              icon={user ? 'cloud-check-outline' : 'cloud-upload-outline'}
              label="Account & backup"
              hint={user ? `Signed in as ${user.email}` : 'Optional. Back up and sync your progress'}
              onPress={() => nav.push({ name: 'account' })}
            />
          </Card>
        </FadeSlideIn>

        <FadeSlideIn delay={260}>
          <Card style={s.menu}>
            <MenuRow icon="message-draw" label="Send feedback" hint="Report a bug or share an idea. It really helps!" onPress={() => setFeedbackOpen(true)} />
          </Card>
        </FadeSlideIn>
      </ScrollView>
      <FeedbackSheet visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} where="profile" initialKind="idea" />

    </SafeAreaView>
  );
}

function MenuRow({ icon, label, hint, onPress }: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; label: string; hint: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      style={({ pressed }) => [s.menuRow, pressed && { opacity: 0.7 }]}
    >
      <View style={s.summaryIcon}>
        <MaterialCommunityIcons name={icon} size={20} color={C.link} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.summaryLabel}>{label}</Text>
        <Text style={s.summarySub}>{hint}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={C.muted} />
    </Pressable>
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

function PrefItem({ icon, label, value }: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; label: string; value: string }) {
  return (
    <View style={s.prefItem}>
      <MaterialCommunityIcons name={icon} size={18} color={C.link} />
      <View style={{ flex: 1 }}>
        <Text style={s.prefLabel}>{label}</Text>
        <Text style={s.prefValue} numberOfLines={1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { color: C.text, fontSize: 22, fontWeight: '900' },
  editBtn: { minHeight: 40, paddingHorizontal: 14, borderRadius: 12 },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  profileCard: { alignItems: 'center', gap: 10, paddingVertical: 22, paddingHorizontal: 16, borderRadius: 26 },
  dressBadge: { position: 'absolute', right: -2, bottom: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: C.accent, borderWidth: 2, borderColor: C.panel, alignItems: 'center', justifyContent: 'center' },
  titlePill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.xp, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, marginTop: -4 },
  titleText: { color: C.xpOn, fontSize: 13, fontWeight: '900' },
  giftCard: { flexDirection: 'row', alignItems: 'center', gap: 12, ...SHADOW.md },
  giftIcon: { width: 50, height: 50, borderRadius: 16, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  giftTitle: { color: C.text, fontSize: 15, fontWeight: '900' },
  giftSub: { color: C.muted, fontSize: 12.5 },
  giftBar: { height: 8, borderRadius: 4, backgroundColor: C.panel2, overflow: 'hidden', marginTop: 3 },
  giftFill: { height: '100%', borderRadius: 4, backgroundColor: C.xp },
  goalWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  editBig: { alignSelf: 'stretch', marginTop: 6 },
  prefsCard: { gap: 12, ...SHADOW.md },
  prefsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prefsEdit: { color: C.link, fontSize: 14, fontWeight: '800' },
  prefsGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  prefItem: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 6 },
  prefLabel: { color: C.muted, fontSize: 12, fontWeight: '700' },
  prefValue: { color: C.text, fontSize: 14, fontWeight: '800' },
  name: { color: C.text, fontSize: 22, fontWeight: '900' },
  goalPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  goalText: { color: C.link, fontSize: 12, fontWeight: '800' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  metaBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.panel, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  metaText: { color: C.text, fontSize: 13, fontWeight: '700' },
  statRow: { flexDirection: 'row', gap: 10 },
  summaryCard: { padding: 14, ...SHADOW.md },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  summaryLabel: { color: C.text, fontSize: 15, fontWeight: '700' },
  summarySub: { color: C.muted, fontSize: 12, marginTop: 1 },
  summaryNum: { color: C.link, fontSize: 24, fontWeight: '900' },
  menu: { paddingVertical: 4, ...SHADOW.md },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 56 },
  divider: { height: 1, backgroundColor: C.line },
  row3: { flexDirection: 'row', gap: 10 },
}));
