import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Caption, Card, ConfirmModal, FadeSlideIn, Header, useToast } from '../components/ui';
import { isValidEmail } from '../core/sync';
import { KeyboardSafe } from '../components/KeyboardSafe';
import { useNav } from '../navigation';
import { applyRestored } from '../services/cloudApply';
import { createAccount, lastSyncAt, sendCode, signInWithPassword, signOut, syncNow, useUser, verifyCode } from '../services/cloud';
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
  const [mode, setMode] = useState<'password' | 'email'>('password');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [cooldown, setCooldown] = useState(0);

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

  // Supabase allows one email every 60 s per address; count down instead of failing.
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const onSend = () =>
    run(async () => {
      if (!isValidEmail(email)) throw new Error('Enter a valid email address.');
      if (cooldown > 0) throw new Error(`Please wait ${cooldown} seconds before asking for another email.`);
      try {
        await sendCode(email);
      } catch (e) {
        const wait = String(e instanceof Error ? e.message : e).match(/wait (\d+) seconds/);
        if (wait) setCooldown(Number(wait[1]));
        throw e;
      }
      setStep('code');
      setCode('');
      setCooldown(60);
    });

  const checkPassword = () => {
    if (!isValidEmail(email)) throw new Error('Enter a valid email address.');
    if (password.length < 6) throw new Error('Use a password with at least 6 characters.');
  };
  const onPasswordSignIn = () =>
    run(async () => {
      checkPassword();
      await signInWithPassword(email, password);
      await doSync(true).catch((e) => setError(`Signed in, but sync failed: ${e instanceof Error ? e.message : e}`));
    });
  const onCreateAccount = () =>
    run(async () => {
      checkPassword();
      await createAccount(email, password);
      await doSync(true).catch((e) => setError(`Signed in, but sync failed: ${e instanceof Error ? e.message : e}`));
    });

  const onVerify = () =>
    run(async () => {
      if (!/^\d{6,10}$/.test(code.trim())) throw new Error('Enter the number code from the email.');
      await verifyCode(email, code);
      await doSync(true).catch((e) => setError(`Signed in, but sync failed: ${e instanceof Error ? e.message : e}`));
    });

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <Header title="Account & backup" onBack={nav.back} />
      <KeyboardSafe>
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

              <View style={s.segment} accessibilityRole="tablist">
                {(['password', 'email'] as const).map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => {
                      setMode(m);
                      setError(null);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: mode === m }}
                    style={[s.segBtn, mode === m && s.segOn]}
                  >
                    <MaterialCommunityIcons name={m === 'password' ? 'form-textbox-password' : 'email-fast-outline'} size={17} color={mode === m ? C.accentInk : C.muted} />
                    <Text style={[s.segText, mode === m && { color: C.accentInk }]}>{m === 'password' ? 'Password' : 'Email link'}</Text>
                  </Pressable>
                ))}
              </View>

              {mode === 'password' ? (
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
                    returnKeyType="next"
                    style={s.input}
                    accessibilityLabel="Email address"
                  />
                  <Caption>Password</Caption>
                  <View style={s.pwRow}>
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      placeholder="At least 6 characters"
                      placeholderTextColor={C.muted}
                      secureTextEntry={!showPw}
                      autoCapitalize="none"
                      autoComplete="password"
                      returnKeyType="go"
                      onSubmitEditing={onPasswordSignIn}
                      style={[s.input, { flex: 1, paddingRight: 52 }]}
                      accessibilityLabel="Password"
                    />
                    <Pressable onPress={() => setShowPw((v) => !v)} hitSlop={10} style={s.eye} accessibilityRole="button" accessibilityLabel={showPw ? 'Hide password' : 'Show password'}>
                      <MaterialCommunityIcons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={22} color={C.muted} />
                    </Pressable>
                  </View>
                  <Button label={busy ? 'Signing in…' : 'Sign in'} icon="login" disabled={busy} onPress={onPasswordSignIn} />
                  <Button label="Create account" icon="account-plus-outline" variant="outline" disabled={busy} onPress={onCreateAccount} />
                  <Text style={s.small}>No email needed, so it works even when the email limit is reached. Use the same email and password on a new phone to restore your progress.</Text>
                </View>
              ) : step === 'email' ? (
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
                  <Text style={s.small}>No password needed. I'll email you a sign-in code.</Text>
                </View>
              ) : (
                <View style={{ gap: S.sm }}>
                  <Caption>Code sent to {email.trim()}</Caption>
                  <Text style={s.small}>On this phone, just tap “Sign in” in the email and the app opens signed in. If the email shows a number code instead, type it here. Can’t find it? Check Spam or Promotions.</Text>
                  <TextInput
                    value={code}
                    onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Code from the email"
                    placeholderTextColor={C.muted}
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    maxLength={10}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={onVerify}
                    style={[s.input, s.codeInput]}
                    accessibilityLabel="Sign-in code from your email"
                  />
                  <Button label={busy ? 'Checking…' : 'Sign in'} icon="login" disabled={busy || code.length < 6} onPress={onVerify} />
                  <View style={{ flexDirection: 'row', gap: S.sm }}>
                    <Button label="Change email" variant="outline" onPress={() => setStep('email')} style={{ flex: 1 }} />
                    <Button label={cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend'} variant="outline" disabled={busy || cooldown > 0} onPress={onSend} style={{ flex: 1 }} />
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
      </KeyboardSafe>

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
  segment: { flexDirection: 'row', gap: 4, backgroundColor: C.panel2, borderRadius: R.lg, padding: 4 },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: R.md },
  segOn: { backgroundColor: C.accent },
  segText: { color: C.muted, fontSize: 14, fontWeight: '800' },
  pwRow: { justifyContent: 'center' },
  eye: { position: 'absolute', right: 14 },
}));
