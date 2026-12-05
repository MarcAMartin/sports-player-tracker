import { StyleSheet, View } from 'react-native';
import type { StatHighlight } from '@player-radar/shared';
import { palette } from '@/lib/theme';
import { T } from './text';

export function Highlights({ items, big = false }: { items: StatHighlight[]; big?: boolean }) {
  return (
    <View style={styles.row}>
      {items.slice(0, 4).map((h) => (
        <View key={h.name} style={styles.cell}>
          <T style={[styles.value, big && styles.big]} numberOfLines={1} adjustsFontSizeToFit>
            {h.value}
          </T>
          <T style={styles.label} numberOfLines={1}>
            {h.label}
          </T>
          {big && h.rank ? <T style={styles.rank}>{h.rank}</T> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.04)' },
  value: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  big: { fontSize: 22 },
  label: { fontSize: 10, color: palette.textMuted, fontWeight: '700', letterSpacing: 0.6 },
  rank: { fontSize: 10, color: palette.accent, marginTop: 2 },
});
