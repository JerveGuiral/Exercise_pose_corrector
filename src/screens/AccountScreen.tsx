import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Caption, Card, ConfirmModal, FadeSlideIn, Header, useToast } from '../components/ui';
import { isValidEmail } from '../core/sync';
import { useNav } from '../navigation';
import { applyRestored } from '../services/cloudApply';
import { lastSyncAt, sendCode, signOut, syncNow, useUser, verifyCode } from '../services/cloud';
import { C, R, S, T, themed } from '../theme';
import { Text, TextInput } from '../components/Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

function ago(t: number | null): string {
  if (!t) return 'Never';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(t).toLocaleDateString();
}

export function AccountScreen() {
  const nav = useNav();
  const user = useUser();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [confirmOut, setConfirmOut] = useState(false);

  useEffect(() => {
    lastSyncAt().then(setLastSync);
  }, [user]);

  const local = { profile: nav.profile, settings: nav.settings, reminders: nav.reminders };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const doSync = async (afterSignIn: boolean) => {
    const r = await syncNow(local);
    setLastSync(r.at);
    if (r.restored) {
      await applyRestored(nav, r.restored);
      toast.show('Welcome back! Your progress is restored', 'cloud-check');
    } else if (afterSignIn) {
      toast.show('Signed in. Your progress is backed up', 'cloud-check');
    } else {
      toast.show(r.uploaded || r.downloaded ? `Synced · ${r.uploaded} up, ${r.downloaded} down` : 'Everything is up to date', 'cloud-check');
    }
  };

  const onSend = () =>
    run(async () => {
      if (!isValidEmail(email)) throw new Error('Enter a valid email address.');
      await sendCode(email);
      setStep('code');
      setCode('');
    });

  const onVerify = () =>
    run(async () => {
      if (!/^\d{6}$/.test(code.trim())) throw new Error('Enter the 6-digit code from the email.');
      await verifyCode(email, code);
      await doSync(true).catch((e) => setError(`Signed in, but sync failed: ${e instanceof Error ? e.message : e}`));
    });

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header title="Account & backup" onBack={nav.back} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {user === undefined ? (
            <ActivityIndicator color={C.link} style={{ marginTop: 40 }} />
          ) : user ? (
            <FadeSlideIn style={{ gap: S.md }}>
              <Card style={{ gap: S.md }}>
                <View style={s.row}>
                  <View style={s.icon}>
                    <MaterialCommunityIcons name="account-check" size={24} color={C.link} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Caption>Signed in</Caption>
                    <Text style={T.headline} numberOfLines={1}>
                      {user.email}
                    </Text>
                  </View>
                </View>
                <View style={s.row}>
                  <MaterialCommunityIcons name="cloud-sync-outline" size={20} color={C.muted} />
                  <Text style={s.muted}>Last backup: {ago(lastSync)}</Text>
                </View>
                <Button label={busy ? 'Syncing…' : 'Sync now'} icon="cloud-sync" disabled={busy} onPress={() => run(() => doSync(false))} />
              </Card>
              <Button label="Friends & challenges" icon="trophy-outline" variant="outline" onPress={() => nav.push({ name: 'challenges' })} />
              <Button label="Sign out" icon="logout" variant="outline" onPress={() => setConfirmOut(true)} />
            </FadeSlideIn>
          ) : (
            <FadeSlideIn style={{ gap: S.md }}>
              <View style={s.hero}>
                <View style={s.heroIcon}>
                  <MaterialCommunityIcons name="cloud-lock-outline" size={40} color={C.link} />
                </View>
                <Text style={[T.title, { textAlign: 'center' }]}>Keep your progress safe</Text>
                <Text style={[s.muted, { textAlign: 'center' }]}>An account is optional. Everything keeps working offline.</Text>
              </View>
              <Card style={{ gap: S.sm }}>
                <Perk icon="cloud-upload-outline" text="Back up your streak, plan and history" />
                <Perk icon="cellphone-arrow-down" text="Restore everything on a new phone" />
                <Perk icon="trophy-outline" text="Weekly clean-rep challenges with friends" />
                <Perk icon="shield-lock-outline" text="Only scores and rep counts are synced. Video never leaves your phone." />
              </Card>

              {step === 'email' ? (
                <View style={{ gap: S.sm }}>
                  <Caption>Email</Caption>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={C.muted}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    returnKeyType="send"
                    onSubmitEditing={onSend}
                    style={s.input}
                    accessibilityLabel="Email address"
                  />
                  <Button label={busy ? 'Sending…' : 'Email me a sign-in code'} icon="email-fast-outline" disabled={busy} onPress={onSend} />
                  <Text style={s.small}>No password needed. I'll email you a 6-digit code.</Text>
                </View>
              ) : (
                <View style={{ gap: S.sm }}>
                  <Caption>Code sent to {email.trim()}</Caption>
                  <TextInput
                    value={code}
                    onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    placeholderTextColor={C.muted}
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    maxLength={6}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={onVerify}
                    style={[s.input, s.codeInput]}
                    accessibilityLabel="6-digit sign-in code"
                  />
                  <Button label={busy ? 'Checking…' : 'Sign in'} icon="login" disabled={busy || code.length !== 6} onPress={onVerify} />
                  <View style={{ flexDirection: 'row', gap: S.sm }}>
                    <Button label="Change email" variant="outline" onPress={() => setStep('email')} style={{ flex: 1 }} />
                    <Button label="Resend" variant="outline" disabled={busy} onPress={onSend} style={{ flex: 1 }} />
                  </View>
                </View>
              )}
            </FadeSlideIn>
          )}

          {error && (
            <View style={s.error} accessibilityLiveRegion="polite">
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color={C.bad} />
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <toast.Toast bottom={24} />

      <ConfirmModal
        visible={confirmOut}
        icon="logout"
        title="Sign out?"
        message="Your progress stays on this phone. Sign in again any time to sync."
        onClose={() => setConfirmOut(false)}
        actions={[
          { label: 'Cancel', variant: 'outline', onPress: () => setConfirmOut(false) },
          {
            label: 'Sign out',
            variant: 'danger',
            onPress: async () => {
              setConfirmOut(false);
              await signOut();
              setStep('email');
            },
          },
        ]}
      />
    </SafeAreaView>
  );
}

function Perk({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={s.row}>
      <MaterialCommunityIcons name={icon} size={20} color={C.link} />
      <Text style={[s.body, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  icon: { width: 48, height: 48, borderRadius: R.lg, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', gap: S.sm, paddingVertical: S.md },
  heroIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: S.xs },
  muted: { color: C.muted, fontSize: 14, lineHeight: 20 },
  small: { color: C.muted, fontSize: 12, lineHeight: 17 },
  body: { color: C.text, fontSize: 14, lineHeight: 20 },
  input: { backgroundColor: C.panel, borderRadius: R.lg, borderWidth: 2, borderColor: C.line, paddingHorizontal: S.lg, paddingVertical: 13, color: C.text, fontSize: 17, fontWeight: '700' },
  codeInput: { fontSize: 28, letterSpacing: 10, textAlign: 'center' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.badSoft, borderRadius: R.md, padding: 12 },
  errorText: { flex: 1, color: C.badInk, fontSize: 13, fontWeight: '700' },
}));
