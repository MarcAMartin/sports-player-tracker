import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { parseStat, primaryStatIndex, type GameLog } from '@player-radar/shared';
import { palette } from '@/lib/theme';
import { TeamLogo } from './avatar';
import { Chips } from './chips';
import { T } from './text';

const HEIGHT = 150;

export function GameLogBars({ log, games = 10 }: { log: GameLog; games?: number }) {
  const cols = useMemo(
    () =>
      log.labels
        .map((label, i) => ({ key: String(i), label }))
        .filter(({ key }) => log.games.some((g) => Number.isFinite(parseStat(g.values[+key])) && !g.values[+key]?.includes('-'))),
    [log],
  );
  const [col, setCol] = useState(() => primaryStatIndex(log));
  const recent = log.games.slice(0, games).reverse();
  const values = recent.map((g) => parseStat(g.values[col]));
  const finite = values.filter(Number.isFinite);
  const max = Math.max(1, ...finite);
  const avg = finite.length ? finite.reduce((a, b) => a + b, 0) / finite.length : 0;

  return (
    <View style={{ gap: 14 }}>
      <View style={{ marginHorizontal: -16 }}>
        <Chips options={cols} value={String(col)} onChange={(k) => setCol(Number(k))} />
      </View>
      <View style={styles.chart}>
        <View style={[styles.avg, { bottom: (avg / max) * HEIGHT + 22 }]}>
          <T style={styles.avgText}>avg {avg.toFixed(1)}</T>
        </View>
        {recent.map((g, i) => {
          const v = values[i];
          const color = g.result === 'W' ? palette.accent : palette.accent2;
          return (
            <View key={g.eventId} style={styles.col}>
              <T style={styles.value}>{g.values[col]}</T>
              <View style={[styles.bar, { height: Number.isFinite(v) ? Math.max(2, (v / max) * HEIGHT) : 2, backgroundColor: color }]} />
              <View style={{ height: 18, justifyContent: 'center' }}>
                <TeamLogo src={g.opponent?.logo} size={16} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: HEIGHT + 44 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  bar: { width: '100%', borderTopLeftRadius: 5, borderTopRightRadius: 5, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  value: { fontSize: 10, fontWeight: '700', color: palette.textMuted },
  avg: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: palette.warn },
  avgText: { position: 'absolute', right: 0, top: -16, fontSize: 10, color: palette.warn },
});
