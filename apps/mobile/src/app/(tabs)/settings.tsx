import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Linking, Platform, Switch, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import { NOTIFICATION_TYPES } from '@player-radar/shared';
import { useAuth, useWatchlist } from '@player-radar/shared/react';
import { Screen } from '@/components/screen';
import { Button, Row, s, Seg, T } from '@/components/ui';
import { api, clearDeviceData } from '@/lib/api';
import { showAdPrivacyOptions, usePrivacyOptionsRequired } from '@/lib/consent';
import { askPermission, setNotificationPref, useNotificationPrefs, usePermission } from '@/lib/notifications';
import { GAMES_TAB_KEY, SCANNER_TAB_KEY, setPref, usePref, useScannerTab } from '@/lib/prefs';
import { APPEARANCE_KEY, APPEARANCES, c, setAppearance, themed, type AppearancePref } from '@/lib/theme';

const SITE = 'https://www.mystatline.com';

export default function Settings() {
  const { user, status, setUser, signOut } = useAuth();
  const { entries } = useWatchlist();
  const guest = status === 'guest';
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const adPrivacy = usePrivacyOptionsRequired();

  const save = async () => {
    setSaving(true);
    setMessage(undefined);
    try {
      setUser(await api.auth.updateMe({ name: name.trim() }));
      setMessage('Saved');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="Settings">
      {guest ? (
        <Section title="Account">
          <T tone="muted" size="sm">
            {entries.length
              ? `You're browsing as a guest. The ${entries.length === 1 ? 'player' : `${entries.length} players`} you track ${entries.length === 1 ? 'is' : 'are'} saved on this phone only. Create a free account to keep them on every device; they'll move over automatically.`
              : "You're browsing as a guest, so the players you track are saved on this phone only. Create a free account to keep them on every device."}
          </T>
          <Button title="Create account or sign in" kind="primary" onPress={() => router.push('/login')} />
          <Button title="Leave guest mode" kind="ghost" onPress={() => signOut()} />
        </Section>
      ) : (
        <Section title="Account">
          <T size="xs" tone="muted" bold>
            NAME
          </T>
          <Row>
            <TextInput
              value={name}
              onChangeText={setName}
              maxLength={80}
              style={input}
              placeholderTextColor={c.textDim}
              autoComplete="name"
              accessibilityLabel="Name"
            />
            <Button title="Save" size="sm" busy={saving} disabled={!name.trim() || name === user?.name} onPress={save} />
          </Row>
          {message ? (
            <T size="xs" tone="muted">
              {message}
            </T>
          ) : null}
          <KV k="Email" v={user?.email} />
          <KV k="Sign-in" v="Password + emailed 6-digit code" />
          <KV k="Member since" v={user ? new Date(user.createdAt).toLocaleDateString() : ''} />
          <KV k="Players tracked" v={String(entries.length)} />
          <Button title="Sign out" kind="danger" onPress={() => signOut()} />
        </Section>
      )}

      <TabSettings />

      <ScannerSettings />

      <AppearanceSettings />

      {Platform.OS === 'ios' && <NotificationSettings />}

      {!guest && <DeleteAccount />}

      <Section title="About">
        <T tone="muted" size="sm">
          Player stats, game logs and schedules come from public sports data feeds and refresh every few minutes. Betting lines are for information only.
        </T>
        <Row style={{ flexWrap: 'wrap' }}>
          <Button title="Privacy policy" size="sm" kind="ghost" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/privacy`)} />
          <Button title="Support" size="sm" kind="ghost" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/support`)} />
          {adPrivacy && <Button title="Ad privacy choices" size="sm" kind="ghost" onPress={() => void showAdPrivacyOptions()} />}
        </Row>
        <T tone="dim" size="xs">
          StatLine {Constants.expoConfig?.version ?? ''}
        </T>
      </Section>
    </Screen>
  );
}

/** Player Focus: hide the Games tab (it's on unless turned off). */
function TabSettings() {
  const on = usePref(GAMES_TAB_KEY, 'on', ['on', 'off']) === 'on';
  return (
    <Section title="Player Focus">
      <T tone="muted" size="sm">
        Keep StatLine about the players you track. Turn the Games tab off to hide every other game.
      </T>
      <Row style={{ justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T size="sm" bold>
            Disable Games tab
          </T>
          <T size="xs" tone="muted">
            Hides every game by day, with scores, schedules and standings.
          </T>
        </View>
        <Switch value={!on} onValueChange={(v) => setPref(GAMES_TAB_KEY, v ? 'off' : 'on')} trackColor={{ true: c.accent, false: c.sunken }} accessibilityLabel="Disable the Games tab" />
      </Row>
    </Section>
  );
}

/** Card Scanner: in the Tracker header (default) or its own tab. */
function ScannerSettings() {
  const inTab = useScannerTab();
  return (
    <Section title="Card Scanner">
      <Row style={{ justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T size="sm" bold>
            Card Scanner in tab bar
          </T>
          <T size="xs" tone="muted">
            Gives the scanner its own tab instead of the button on Tracker. Cards are read on your phone; pictures are never uploaded or saved.
          </T>
        </View>
        <Switch value={inTab} onValueChange={(v) => setPref(SCANNER_TAB_KEY, v ? 'on' : 'off')} trackColor={{ true: c.accent, false: c.sunken }} accessibilityLabel="Card Scanner in tab bar" />
      </Row>
    </Section>
  );
}

/** Dark (default), light, or match the phone. The widget and Live Activity stay dark. */
function AppearanceSettings() {
  const pref = usePref<AppearancePref>(APPEARANCE_KEY, 'dark', APPEARANCES);
  return (
    <Section title="Appearance">
      <Seg
        options={[
          { key: 'dark', label: 'Dark' },
          { key: 'light', label: 'Light' },
          { key: 'system', label: 'System' },
        ]}
        value={pref}
        onChange={(k) => {
          if (k !== pref) setAppearance(k, setPref);
        }}
      />
      <T tone="dim" size="xs">
        System follows your iPhone&apos;s light or dark setting.
      </T>
    </Section>
  );
}

/** One switch per kind of alert; iOS-level permission comes first. */
function NotificationSettings() {
  const prefs = useNotificationPrefs();
  const [permission, setPermission] = usePermission();
  const off = permission !== 'granted';
  return (
    <Section title="Notifications">
      <T tone="muted" size="sm">
        Alerts about the players you track and their games.
      </T>
      {permission === 'denied' ? (
        <>
          <T tone="warn" size="sm">
            Notifications are turned off for StatLine in iOS Settings.
          </T>
          <Button title="Open iOS Settings" size="sm" onPress={() => Linking.openSettings()} />
        </>
      ) : permission === 'undetermined' ? (
        <Button title="Turn on notifications" kind="primary" size="sm" onPress={() => askPermission().then(setPermission)} />
      ) : null}
      {NOTIFICATION_TYPES.map((t) => (
        <Row key={t.key} style={{ justifyContent: 'space-between', gap: 12, opacity: off ? 0.5 : 1 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size="sm" bold>
              {t.label}
            </T>
            <T size="xs" tone="muted">
              {t.description}
            </T>
          </View>
          <Switch
            value={prefs[t.key]}
            disabled={off}
            onValueChange={(on) => setNotificationPref(t.key, on)}
            trackColor={{ true: c.accent, false: c.sunken }}
            accessibilityLabel={t.label}
          />
        </Row>
      ))}
    </Section>
  );
}

/** Permanently deletes the account after the password is re-entered, then wipes this phone. */
function DeleteAccount() {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await api.auth.deleteAccount(password);
      // The server already ended every session: wipe local data and go back to the login screen.
      await clearDeviceData();
      await signOut();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const confirm = () =>
    Alert.alert('Delete your account?', 'This permanently deletes your account, your tracked players and every signed-in session. It can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ]);

  return (
    <Section title="Delete account" danger>
      {!open ? (
        <>
          <T tone="muted" size="sm">
            Permanently delete your StatLine account and the players you track. This can&apos;t be undone.
          </T>
          <Button title="Delete account…" kind="danger" onPress={() => setOpen(true)} />
        </>
      ) : (
        <>
          <T tone="warn" size="sm">
            Enter your password to confirm.
          </T>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            autoFocus
            style={input}
            placeholder="Password"
            placeholderTextColor={c.textDim}
            accessibilityLabel="Password"
          />
          {error ? (
            <T tone="loss" size="sm">
              {error}
            </T>
          ) : null}
          <Button title="Permanently delete my account" kind="danger" busy={busy} disabled={!password} onPress={confirm} />
          <Button
            title="Cancel"
            kind="ghost"
            onPress={() => {
              setOpen(false);
              setPassword('');
              setError(undefined);
            }}
          />
        </>
      )}
    </Section>
  );
}

function Section({ title, danger, children }: { title: string; danger?: boolean; children: React.ReactNode }) {
  return (
    <View style={[s.card, { gap: 10, padding: 14 }, danger && { borderColor: 'rgba(255,92,122,0.4)' }]}>
      <T bold size="lg" tone={danger ? 'loss' : 'default'}>
        {title}
      </T>
      {children}
    </View>
  );
}

function KV({ k, v }: { k: string; v?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <T tone="muted" size="sm">
        {k}
      </T>
      <T size="sm" style={{ flexShrink: 1, textAlign: 'right' }}>
        {v}
      </T>
    </Row>
  );
}

const input = themed(() => ({
  flex: 1,
  height: 44,
  color: c.text,
  fontSize: 16,
  backgroundColor: c.sunken,
  borderRadius: 10,
  borderWidth: 1,
  borderColor: c.border,
  paddingHorizontal: 12,
}) as const);
