import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, TextInput, View, type LayoutChangeEvent, type ScrollViewInstance, type TextInputInstance, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AuthChallenge } from '@player-radar/shared';
import { useAuth } from '@player-radar/shared/react';
import { HeroBrand, HeroGlow, HeroPitch } from '@/components/hero';
import { Button, T } from '@/components/ui';
import { api } from '@/lib/api';
import { c } from '@/lib/theme';

type Mode = 'signin' | 'signup' | 'forgot';

/** Email + password, then the 6-digit code we email. Sign-up and password reset use the same code step. */
export default function Login() {
  const { completeSignIn, continueAsGuest, status } = useAuth();
  const insets = useSafeAreaInsets();
  const isGuest = status === 'guest';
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
  const codeRef = useRef<TextInputInstance>(null);

  // Keyboard: the form sits low on the screen, so when the keyboard opens, scroll until the main
  // button (Continue / Verify) is just above it, with the field being typed in still in view.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const viewHeight = useRef(0);
  const action = useRef({ y: 0, height: 0 });
  const onActionLayout = (e: LayoutChangeEvent) => {
    action.current = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height };
  };
  const keyboard = useRef(0);
  const showAction = () => {
    if (!keyboard.current) return;
    // iOS lays the keyboard over the screen; Android has already shrunk the window.
    const covered = Platform.OS === 'ios' ? keyboard.current : 0;
    const y = action.current.y + action.current.height + 16 - (viewHeight.current - covered);
    if (y > 0) scrollRef.current?.scrollTo({ y, animated: true });
  };
  useEffect(() => {
    const update = (e: { endCoordinates: { height: number; screenY: number } }) => {
      keyboard.current = e.endCoordinates.screenY > 0 ? e.endCoordinates.height : 0;
      showAction();
    };
    // Also on a frame change: the password keyboard is shorter than the email one, and iOS shrinks
    // the room under the form to match, which would slide the button back under the keyboard.
    const subs = [
      Keyboard.addListener('keyboardDidShow', update),
      Keyboard.addListener('keyboardDidChangeFrame', update),
      Keyboard.addListener('keyboardDidHide', () => (keyboard.current = 0)),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, []);
  // Moving to another field with the keyboard already open: iOS scrolls that field into view, then we
  // put the button back above the keyboard.
  const onFieldFocus = () => setTimeout(showAction, 60);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const gotChallenge = (ch: AuthChallenge) => {
    setChallenge(ch);
    setCode('');
    setCooldown(30);
    setTimeout(() => codeRef.current?.focus(), 80);
  };

  const submitCredentials = () =>
    run(async () => {
      const e = email.trim();
      if (mode === 'signin') gotChallenge(await api.auth.login({ email: e, password }));
      else if (mode === 'signup') gotChallenge(await api.auth.signup({ name: name.trim(), email: e, password }));
      else gotChallenge(await api.auth.forgot(e));
    });

  const submitCode = (value = code) =>
    run(async () => {
      if (!challenge) return;
      const sess =
        challenge.purpose === 'reset'
          ? await api.auth.reset({ challengeId: challenge.challengeId, code: value, password: newPassword })
          : await api.auth.verify({ challengeId: challenge.challengeId, code: value });
      await completeSignIn(sess);
      router.replace('/');
    });

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(undefined);
    setChallenge(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <HeroGlow />
      <ScrollView
        ref={scrollRef}
        onLayout={(e) => (viewHeight.current = e.nativeEvent.layout.height)}
        // iOS adds room under the content for the keyboard so everything can scroll above it.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: 22, paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        <HeroBrand
          size={challenge ? 44 : 64}
          right={
            isGuest ? (
              <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close" style={{ alignSelf: 'flex-start' }}>
                <T tone="muted" size="xl">
                  ✕
                </T>
              </Pressable>
            ) : null
          }
        />
        {!challenge && mode !== 'forgot' && (
          <View style={{ marginTop: 10, marginBottom: 8 }}>
            <HeroPitch />
          </View>
        )}

        {!challenge ? (
          <>
            <T bold="heavy" size="xl">
              {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create your free account' : 'Reset your password'}
            </T>
            <T tone="muted" size="sm">
              {mode === 'forgot' ? "We'll email you a code to choose a new password." : "We'll email you a 6-digit code to confirm it's you."}
            </T>
            {mode === 'signup' && <Field label="Name" onFocus={onFieldFocus} value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={80} />}
            <Field
              label="Email" onFocus={onFieldFocus}
              value={email}
              onChangeText={setEmail}
              autoComplete="email"
              textContentType="emailAddress"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {mode !== 'forgot' && (
              <Field
                label="Password" onFocus={onFieldFocus}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                textContentType={mode === 'signup' ? 'newPassword' : 'password'}
                hint={mode === 'signup' ? 'At least 8 characters' : undefined}
                onSubmitEditing={submitCredentials}
                returnKeyType="go"
              />
            )}
            {error ? (
              <T tone="loss" size="sm">
                {error}
              </T>
            ) : null}
            <View onLayout={onActionLayout}>
              <Button
                title={mode === 'signin' ? 'Continue' : mode === 'signup' ? 'Create account' : 'Email me a code'}
                kind="primary"
                busy={busy}
                disabled={!email.trim() || (mode !== 'forgot' && !password) || (mode === 'signup' && (!name.trim() || password.length < 8))}
                onPress={submitCredentials}
              />
            </View>
            {mode === 'signin' ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <LinkText onPress={() => switchMode('forgot')}>Forgot password?</LinkText>
                <LinkText onPress={() => switchMode('signup')}>Create an account</LinkText>
              </View>
            ) : (
              <LinkText onPress={() => switchMode('signin')}>{mode === 'signup' ? 'Already have an account? Sign in' : '← Back to sign in'}</LinkText>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
              <T tone="dim" size="xs">
                or
              </T>
              <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
            </View>
            <Button
              title={isGuest ? '← Keep browsing as a guest' : 'Browse without an account →'}
              kind="ghost"
              onPress={async () => {
                if (isGuest) return router.back();
                await continueAsGuest();
                router.replace('/tracker');
              }}
            />
            <T tone="muted" size="xs" style={{ textAlign: 'center' }}>
              {isGuest
                ? 'Players you tracked as a guest move into your account when you sign in.'
                : 'Search and track players right away. Your list stays on this phone until you sign up.'}
            </T>
          </>
        ) : (
          <>
            <T bold="heavy" size="xxl">
              Check your email
            </T>
            <T tone="muted" size="sm">
              We sent a 6-digit code to <T bold>{challenge.sentTo}</T>. It expires in 10 minutes.
            </T>
            <Field
              ref={codeRef}
              label="Verification code" onFocus={onFieldFocus}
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
              big
            />
            {challenge.purpose === 'reset' && (
              <Field
                label="New password" onFocus={onFieldFocus}
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
                hint="At least 8 characters"
              />
            )}
            {error ? (
              <T tone="loss" size="sm">
                {error}
              </T>
            ) : null}
            <View onLayout={onActionLayout}>
              <Button
                title={challenge.purpose === 'reset' ? 'Set new password' : 'Verify & sign in'}
                kind="primary"
                busy={busy}
                disabled={code.length !== 6 || (challenge.purpose === 'reset' && newPassword.length < 8)}
                onPress={() => submitCode()}
              />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <LinkText disabled={cooldown > 0 || busy} onPress={() => run(async () => gotChallenge(await api.auth.resend(challenge.challengeId)))}>
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </LinkText>
              <LinkText onPress={() => setChallenge(null)}>Use a different email</LinkText>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Field({ label, hint, big, ref, ...props }: TextInputProps & { label: string; hint?: string; big?: boolean; ref?: React.Ref<TextInputInstance> }) {
  return (
    <View style={{ gap: 5 }}>
      <T size="xs" tone="muted" bold>
        {label.toUpperCase()}
      </T>
      <TextInput
        ref={ref}
        placeholderTextColor={c.textDim}
        accessibilityLabel={label}
        style={{
          height: big ? 56 : 48,
          color: c.text,
          fontSize: big ? 26 : 16,
          letterSpacing: big ? 8 : 0,
          textAlign: big ? 'center' : 'left',
          backgroundColor: c.surface,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: c.border,
          paddingHorizontal: 14,
          fontVariant: ['tabular-nums'],
        }}
        {...props}
      />
      {hint ? (
        <T size="xs" tone="dim">
          {hint}
        </T>
      ) : null}
    </View>
  );
}

function LinkText({ children, onPress, disabled }: { children: React.ReactNode; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} accessibilityRole="button">
      <T tone={disabled ? 'dim' : 'blue'} size="sm" bold>
        {children}
      </T>
    </Pressable>
  );
}
