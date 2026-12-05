import { useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import { useAsync, useAuth, useWatchlist } from '@player-radar/shared/react';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Field } from '@/components/field';
import { Screen } from '@/components/screen';
import { T } from '@/components/text';
import { API_URL, api } from '@/lib/api';
import { palette } from '@/lib/theme';

export default function SettingsScreen() {
  const { user, setUser, signOut } = useAuth();
  const { entries } = useWatchlist();
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const health = useAsync(() => api.health(), []);

  const save = async () => {
    setSaving(true);
    setMessage(undefined);
    try {
      setUser(await api.auth.updateMe({ name }));
      setMessage('Saved');
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const confirmSignOut = () => {
    if (Platform.OS === 'web') return void signOut();
    Alert.alert('Sign out?', 'You will need your password and an emailed code to sign back in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <Screen title="Settings">
      <Card title="Account">
        <Field label="Name" value={name} onChangeText={setName} maxLength={80} autoCapitalize="words" />
        {name.trim() !== user?.name && <Button title="Save name" variant="ghost" busy={saving} disabled={!name.trim()} onPress={save} />}
        {message && <T variant="small">{message}</T>}
        <Row label="Email" value={user?.email} />
        <Row label="Sign-in" value="Password + emailed 6-digit code" />
        <Row label="Players tracked" value={String(entries.length)} />
        <Button title="Sign out" variant="danger" onPress={confirmSignOut} />
      </Card>

      <Card title="Server">
        <Row label="API address" value={API_URL} mono />
        <Row
          label="Status"
          value={health.loading ? 'Checking…' : health.error ? `Offline: ${health.error.message}` : `● Connected (v${health.data?.version})`}
          color={health.loading ? undefined : health.error ? palette.loss : palette.win}
        />
        <Row label="Code delivery" value={health.data ? (health.data.email === 'smtp' ? 'Email (SMTP)' : 'Server console (SMTP not set up)') : '—'} />
        <Button title="Test connection" variant="ghost" onPress={health.reload} />
      </Card>

      <Card title="About">
        <T variant="small">
          Player Radar runs on your own server. Stats, schedules and headlines come from ESPN&apos;s public data feeds and refresh every few
          minutes.
        </T>
      </Card>
    </Screen>
  );
}

function Row({ label, value, mono, color }: { label: string; value?: string; mono?: boolean; color?: string }) {
  return (
    <View style={styles.row}>
      <T variant="label" style={{ fontSize: 10 }}>
        {label}
      </T>
      <T style={[{ fontWeight: '600' }, mono && { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 13 }, color && { color }]}>
        {value}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 3 },
});
