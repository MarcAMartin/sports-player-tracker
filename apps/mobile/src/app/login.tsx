import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AuthChallenge } from '@player-radar/shared';
import { useAuth } from '@player-radar/shared/react';
import { Button } from '@/components/button';
import { Field, type TextInputRef } from '@/components/field';
import { T } from '@/components/text';
import { api } from '@/lib/api';
import { palette } from '@/lib/theme';

type Mode = 'signin' | 'signup' | 'forgot';

/** Email + password, then the 6-digit code we email (two-factor). */
export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { completeSignIn } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<AuthChallenge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<TextInputRef>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const gotChallenge = (c: AuthChallenge) => {
    setChallenge(c);
    setCode('');
    setCooldown(30);
    setTimeout(() => codeRef.current?.focus(), 100);
  };

  const submitCredentials = () =>
    run(async () => {
      if (mode === 'signin') gotChallenge(await api.auth.login({ email, password }));
      else if (mode === 'signup') gotChallenge(await api.auth.signup({ name, email, password }));
      else gotChallenge(await api.auth.forgot(email));
    });

  const submitCode = (value = code) =>
    run(async () => {
      if (!challenge) return;
      const s =
        challenge.purpose === 'reset'
          ? await api.auth.reset({ challengeId: challenge.challengeId, code: value, password: newPassword })
          : await api.auth.verify({ challengeId: challenge.challengeId, code: value });
      await completeSignIn(s);
    });

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(undefined);
    setChallenge(null);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: palette.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <View style={styles.mark}>
            <View style={styles.markInner} />
          </View>
          <T variant="heading">Player Radar</T>
        </View>

        {!challenge ? (
          <View style={styles.form}>
            <T variant="title" style={{ fontSize: 28 }}>
              {mode === 'signin' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : 'Reset your password'}
            </T>
            <T variant="muted">{mode === 'forgot' ? "We'll email you a code to choose a new password." : "We'll email you a 6-digit code to confirm it's you."}</T>
            {mode === 'signup' && <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" />}
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
            />
            {mode !== 'forgot' && (
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                textContentType={mode === 'signup' ? 'newPassword' : 'password'}
                hint={mode === 'signup' ? 'At least 8 characters' : undefined}
                onSubmitEditing={submitCredentials}
              />
            )}
            {error && <T style={styles.error}>{error}</T>}
            <Button
              title={mode === 'signin' ? 'Continue' : mode === 'signup' ? 'Create account' : 'Email me a code'}
              busy={busy}
              disabled={!email || (mode !== 'forgot' && !password) || (mode === 'signup' && !name)}
              onPress={submitCredentials}
            />
            {mode === 'signin' ? (
              <View style={styles.links}>
                <Button title="Forgot password?" variant="link" onPress={() => switchMode('forgot')} />
                <Button title="Create an account" variant="link" onPress={() => switchMode('signup')} />
              </View>
            ) : (
              <Button title={mode === 'signup' ? 'Already have an account? Sign in' : '← Back to sign in'} variant="link" onPress={() => switchMode('signin')} />
            )}
          </View>
        ) : (
          <View style={styles.form}>
            <T variant="title" style={{ fontSize: 28 }}>
              Check your email
            </T>
            <T variant="muted">
              We sent a 6-digit code to <T style={{ fontWeight: '700' }}>{challenge.sentTo}</T>. It expires in 10 minutes.
            </T>
            <Field
              ref={codeRef}
              label="Verification code"
              value={code}
              onChangeText={(t) => {
                const v = t.replace(/\D/g, '').slice(0, 6);
                setCode(v);
                if (v.length === 6 && challenge.purpose !== 'reset' && !busy) submitCode(v);
              }}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              placeholder="••••••"
              style={styles.code}
            />
            {challenge.purpose === 'reset' && (
              <Field
                label="New password"
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
                hint="At least 8 characters"
              />
            )}
            {error && <T style={styles.error}>{error}</T>}
            <Button
              title={challenge.purpose === 'reset' ? 'Set new password' : 'Verify & sign in'}
              busy={busy}
              disabled={code.length !== 6 || (challenge.purpose === 'reset' && newPassword.length < 8)}
              onPress={() => submitCode()}
            />
            <View style={styles.links}>
              <Button
                title={cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                variant="link"
                disabled={cooldown > 0 || busy}
                onPress={() => run(async () => gotChallenge(await api.auth.resend(challenge.challengeId)))}
              />
              <Button title="Different email" variant="link" onPress={() => setChallenge(null)} />
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, paddingHorizontal: 24, gap: 36 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  markInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.accent },
  form: { gap: 16 },
  links: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  error: { color: palette.loss, backgroundColor: 'rgba(255,92,122,0.12)', padding: 10, borderRadius: 10, overflow: 'hidden' },
  code: { fontSize: 28, letterSpacing: 12, textAlign: 'center', fontWeight: '700' },
});
