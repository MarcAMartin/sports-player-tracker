import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import { buildRadar, radarPolygon, radarVertices, type StatTable } from '@player-radar/shared';
import { palette } from '@/lib/theme';
import { T } from './text';

const COLORS = [palette.accent, palette.accent2];

/** Season vs career radar - same math as the website via @player-radar/shared. */
export function RadarChart({ stats, size = 300 }: { stats?: StatTable; size?: number }) {
  const data = buildRadar(stats);
  if (!data) return <T variant="muted">Not enough rate stats to draw a radar.</T>;
  const c = size / 2;
  const r = c - 44;
  const n = data.axes.length;

  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {[0.25, 0.5, 0.75, 1].map((ring) => (
          <Polygon key={ring} points={radarPolygon(Array(n).fill(ring), c, c, r)} fill="none" stroke={palette.border} strokeWidth={1} />
        ))}
        {radarVertices(Array(n).fill(1), c, c, r).map(([x, y], i) => (
          <Line key={i} x1={c} y1={c} x2={x} y2={y} stroke={palette.border} strokeWidth={1} />
        ))}
        {[1, 0].map((s) =>
          data.series[s] ? (
            <Polygon
              key={s}
              points={radarPolygon(data.axes.map((a) => a.scaled[s]), c, c, r)}
              fill={COLORS[s]}
              fillOpacity={s === 0 ? 0.28 : 0.12}
              stroke={COLORS[s]}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ) : null,
        )}
        {radarVertices(data.axes.map((a) => a.scaled[0]), c, c, r).map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r={3} fill={palette.accent} />
        ))}
        {radarVertices(Array(n).fill(1.2), c, c, r).map(([x, y], i) => (
          <SvgText
            key={i}
            x={x}
            y={y + 4}
            fill={palette.textMuted}
            fontSize={11}
            fontWeight="700"
            textAnchor={Math.abs(x - c) < 4 ? 'middle' : x > c ? 'start' : 'end'}>
            {data.axes[i].label}
          </SvgText>
        ))}
      </Svg>
      <View style={styles.legend}>
        {data.series.map((s, i) => (
          <View key={s} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: COLORS[i] }]} />
            <T variant="small">{s}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
});
