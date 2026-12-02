import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mascot } from '../components/Mascot';
import { KeyboardSafe } from '../components/KeyboardSafe';
import { Button, Caption, Card, ConfirmModal, EmptyState, FadeSlideIn, Header } from '../components/ui';
import type { AvatarStyle } from '../core/models';
import { normalizeCode } from '../core/sync';
import { useNav } from '../navigation';
import {
  type Challenge,
  type LeaderRow,
  createChallenge,
  joinChallenge,
  leaderboard,
  leaveChallenge,
  myChallenges,
  syncNow,
  useUser,
} from '../services/cloud';
import { C, R, S, SHADOW, T, scoreColor, tabular, themed } from '../theme';
import { Text, TextInput } from '../components/Text';

const daysLeft = (c: Challenge) => Math.max(0, Math.ceil((new Date(c.ends_at).getTime() - Date.now()) / 864e5));
const isActive = (c: Challenge) => new Date(c.ends_at).getTime() > Date.now();
const medal = (i: number) => [C.gold, C.silver, C.bronze][i];

export function ChallengesScreen() {
  const nav = useNav();
  const user = useUser();
  const [list, setList] = useState<Challenge[] | null>(null);
  const [open, setOpen] = useState<Challenge | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setList(await myChallenges());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setList([]);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    refresh();
    // Make sure my latest sessions count on the leaderboards.
    syncNow({ profile: nav.profile, settings: nav.settings, reminders: nav.reminders }).catch(() => {});
  }, [user, refresh, nav.profile, nav.settings, nav.reminders]);

  if (open) return <ChallengeDetail challenge={open} onBack={() => (setOpen(null), refresh())} />;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header title="Challenges" onBack={nav.back} />
      {user === undefined ? (
        <ActivityIndicator color={C.link} style={{ marginTop: 40 }} />
      ) : !user ? (
        <View style={s.pad}>
          <EmptyState
            icon="trophy-outline"
            title="Challenge your friends"
            message="Sign in to start a 7-day challenge. The winner is whoever does the most clean reps, not the most sloppy ones."
            action="Sign in"
            onAction={() => nav.push({ name: 'account' })}
          />
        </View>
      ) : (
        <KeyboardSafe>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}>
          <FadeSlideIn>
            <View style={s.rule}>
              <MaterialCommunityIcons name="check-decagram" size={22} color={C.link} />
              <Text style={s.ruleText}>
                Only <Text style={{ fontWeight: '900' }}>clean reps</Text> (form score 85+) count. Good form beats fast, sloppy reps.
              </Text>
            </View>
          </FadeSlideIn>

          {list === null ? (
            <ActivityIndicator color={C.link} />
          ) : (
            list.map((c, i) => (
              <FadeSlideIn key={c.id} delay={40 + i * 40}>
                <Pressable
                  onPress={() => setOpen(c)}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.title}. ${isActive(c) ? `${daysLeft(c)} days left` : 'Ended'}`}
                  style={({ pressed }) => [s.item, !isActive(c) && { opacity: 0.6 }, pressed && { transform: [{ scale: 0.98 }] }]}
                >
                  <View style={s.itemIcon}>
                    <MaterialCommunityIcons name={isActive(c) ? 'trophy' : 'trophy-outline'} size={24} color={C.warn} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={T.headline}>{c.title}</Text>
                    <Text style={s.muted}>{isActive(c) ? `${daysLeft(c)} days left · code ${c.code}` : 'Ended'}</Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={22} color={C.muted} />
                </Pressable>
              </FadeSlideIn>
            ))
          )}

          <NewChallenge onDone={(c) => setOpen(c)} />

          {error && <Text style={s.error}>{error}</Text>}
        </ScrollView>
        </KeyboardSafe>
      )}
    </SafeAreaView>
  );
}

function NewChallenge({ onDone }: { onDone: (c: Challenge) => void }) {
  const [title, setTitle] = useState('Clean-rep week');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async (fn: () => Promise<Challenge>) => {
    setBusy(true);
    setError(null);
    try {
      onDone(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card style={{ gap: S.sm }}>
        <Caption icon="trophy-outline">Start a 7-day challenge</Caption>
        <TextInput value={title} onChangeText={setTitle} maxLength={40} style={s.input} accessibilityLabel="Challenge name" placeholder="Challenge name" placeholderTextColor={C.muted} />
        <Button label="Create & get invite code" icon="plus" disabled={busy || !title.trim()} onPress={() => go(() => createChallenge(title.trim()))} />
      </Card>
      <Card style={{ gap: S.sm }}>
        <Caption icon="ticket-confirmation-outline">Got a code from a friend?</Caption>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <TextInput
            value={code}
            onChangeText={(t) => setCode(t.toUpperCase())}
            maxLength={8}
            autoCapitalize="characters"
            placeholder="ABC123"
            placeholderTextColor={C.muted}
            style={[s.input, { flex: 1, letterSpacing: 4, textAlign: 'center' }]}
            accessibilityLabel="Invite code"
          />
          <Button
            label="Join"
            disabled={busy || !normalizeCode(code)}
            onPress={() => go(() => joinChallenge(normalizeCode(code)!))}
            style={{ paddingHorizontal: 24 }}
          />
        </View>
      </Card>
      {error && <Text style={s.error}>{error}</Text>}
    </>
  );
}

function ChallengeDetail({ challenge: c, onBack }: { challenge: Challenge; onBack: () => void }) {
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await leaderboard(c.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [c.id]);
  useEffect(() => {
    load();
  }, [load]);

  const invite = () =>
    Share.share({
      message: `Join my Pip Coach challenge "${c.title}"! Open the app → Profile → Friends & challenges and enter code ${c.code}. Only clean reps count 💪`,
    });

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header title={c.title} onBack={onBack} />
      <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
        <Card style={s.codeCard}>
          <View style={{ flex: 1 }}>
            <Caption>Invite code</Caption>
            <Text style={[s.code, tabular]} selectable>
              {c.code}
            </Text>
            <Text style={s.muted}>{isActive(c) ? `${daysLeft(c)} days left` : 'This challenge has ended'}</Text>
          </View>
          {isActive(c) && <Button label="Invite" icon="share-variant" onPress={invite} />}
        </Card>

        <Caption icon="podium">Leaderboard · clean reps</Caption>
        {error ? (
          <Text style={s.error}>{error}</Text>
        ) : rows === null ? (
          <ActivityIndicator color={C.link} />
        ) : (
          rows.map((r, i) => (
            <FadeSlideIn key={r.user_id} delay={i * 40}>
              <View
                style={[s.leader, r.is_me && s.leaderMe]}
                accessible
                accessibilityLabel={`Rank ${i + 1}, ${r.is_me ? 'you' : r.display_name}, ${r.clean_reps} clean reps, ${r.sessions} sessions${r.avg_score != null ? `, average form ${r.avg_score}` : ''}`}
              >
                <View style={[s.rank, i < 3 && r.clean_reps > 0 && { backgroundColor: medal(i) }]}>
                  <Text style={[s.rankText, i < 3 && r.clean_reps > 0 && { color: C.accentInk }]}>{i + 1}</Text>
                </View>
                <Mascot size={36} mood={i === 0 && r.clean_reps > 0 ? 'proud' : 'happy'} theme={(r.avatar as AvatarStyle) ?? 'teal'} />
                <View style={{ flex: 1 }}>
                  <Text style={s.name} numberOfLines={1}>
                    {r.is_me ? `${r.display_name} (you)` : r.display_name}
                  </Text>
                  <Text style={s.muted}>
                    {r.sessions} sessions
                    {r.avg_score != null && (
                      <Text style={{ color: scoreColor(r.avg_score), fontWeight: '800' }}> · form {r.avg_score}</Text>
                    )}
                  </Text>
                </View>
                <Text style={[s.reps, tabular]}>{r.clean_reps}</Text>
              </View>
            </FadeSlideIn>
          ))
        )}
        {rows && rows.length === 1 && <Text style={[s.muted, { textAlign: 'center' }]}>It's just you so far. Tap Invite and send the code to a friend!</Text>}

        <Button label="Leave challenge" icon="exit-run" variant="outline" onPress={() => setConfirmLeave(true)} />
      </ScrollView>

      <ConfirmModal
        visible={confirmLeave}
        icon="exit-run"
        iconColor={C.bad}
        iconBg={C.badSoft}
        title="Leave this challenge?"
        message="You'll disappear from the leaderboard. You can rejoin with the code while it's running."
        onClose={() => setConfirmLeave(false)}
        actions={[
          { label: 'Stay', variant: 'outline', onPress: () => setConfirmLeave(false) },
          {
            label: 'Leave',
            variant: 'danger',
            onPress: async () => {
              setConfirmLeave(false);
              await leaveChallenge(c.id);
              onBack();
            },
          },
        ]}
      />
    </SafeAreaView>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { flex: 1, padding: S.lg, justifyContent: 'center' },
  content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.md },
  muted: { color: C.muted, fontSize: 13, marginTop: 1 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.accentSoft, borderRadius: R.lg, padding: S.md },
  ruleText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: S.md, ...SHADOW.sm },
  itemIcon: { width: 46, height: 46, borderRadius: R.lg, backgroundColor: C.warnSoft, alignItems: 'center', justifyContent: 'center' },
  input: { backgroundColor: C.panel2, borderRadius: R.md, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 12, color: C.text, fontSize: 16, fontWeight: '700' },
  error: { color: C.badInk, backgroundColor: C.badSoft, borderRadius: R.md, padding: 12, fontWeight: '700' },
  codeCard: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  code: { color: C.text, fontSize: 32, fontWeight: '900', letterSpacing: 6 },
  leader: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: S.md },
  leaderMe: { borderColor: C.accent, borderWidth: 2, backgroundColor: C.accentSoft },
  rank: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  rankText: { color: C.text, fontWeight: '900' },
  name: { color: C.text, fontSize: 16, fontWeight: '800' },
  reps: { color: C.link, fontSize: 26, fontWeight: '900' },
}));
