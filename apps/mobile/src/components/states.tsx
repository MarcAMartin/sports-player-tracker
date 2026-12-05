import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { API_URL } from '@/lib/api';
import { palette } from '@/lib/theme';
import { T } from './text';

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <View style={styles.state}>
      <ActivityIndicator color={palette.accent} />
      <T variant="muted">{label}…</T>
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: Error | string; onRetry?: () => void }) {
  const message = typeof error === 'string' ? error : error.message;
  const offline = message.includes('reach the Player Radar server');
  return (
    <View style={styles.state}>
      <T variant="heading" style={{ color: palette.loss }}>
        {offline ? 'Server offline' : 'Something went wrong'}
      </T>
      <T variant="muted" style={styles.center}>
        {offline ? `Couldn't reach ${API_URL}. Make sure "npm run server" is running on your Mac mini and your phone is on the same Wi-Fi.` : message}
      </T>
      {onRetry && (
        <Pressable onPress={onRetry} style={styles.btn}>
          <T style={{ fontWeight: '700' }}>Try again</T>
        </Pressable>
      )}
    </View>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <View style={[styles.state, styles.empty]}>
      <T variant="heading">{title}</T>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderColor: palette.border, borderRadius: 20, margin: 16 },
  center: { textAlign: 'center' },
  btn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surfaceRaised },
});
