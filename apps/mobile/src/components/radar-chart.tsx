import { View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import { buildRadar, radarPolygon, radarVertices, type StatTable } from '@player-radar/shared';
import { c, themed } from '@/lib/theme';
import { Row, T } from './ui';

const COLORS = themed(() => [c.accent, c.accent2]);

/** "Season vs career" radar, the same chart as the website. */
export function RadarChart({ stats, size = 280 }: { stats?: StatTable; size?: number }) {
  const data = buildRadar(stats);
  if (!data) return null;
  const pad = 42;
  const cx = size / 2;
  const r = cx - pad;
  const n = data.axes.length;
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} accessibilityLabel="Season versus career radar chart">
        {[0.25, 0.5, 0.75, 1].map((ring) => (
          <Polygon key={ring} points={radarPolygon(Array(n).fill(ring), cx, cx, r)} fill="none" stroke={c.border} strokeWidth={1} />
        ))}
        {radarVertices(Array(n).fill(1), cx, cx, r).map(([x, y], i) => (
          <Line key={i} x1={cx} y1={cx} x2={x} y2={y} stroke={c.border} strokeWidth={1} />
        ))}
        {data.series
          .map((_, i) => i)
          .reverse()
          .map((i) => (
            <Polygon
              key={i}
              points={radarPolygon(
                data.axes.map((a) => a.scaled[i]),
                cx,
                cx,
                r,
              )}
              fill={COLORS[i]}
              fillOpacity={i === 0 ? 0.28 : 0.12}
              stroke={COLORS[i]}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ))}
        {radarVertices(
          data.axes.map((a) => a.scaled[0]),
          cx,
          cx,
          r,
        ).map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r={3} fill={COLORS[0]} />
        ))}
        {radarVertices(Array(n).fill(1.2), cx, cx, r).map(([x, y], i) => (
          <SvgText
            key={i}
            x={x}
            y={y + 4}
            fill={c.textMuted}
            fontSize={11}
            fontWeight="700"
            textAnchor={Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end'}
          >
            {data.axes[i].label}
          </SvgText>
        ))}
      </Svg>
      <Row gap={14}>
        {data.series.map((name, i) => (
          <Row key={name} gap={5}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: COLORS[i] }} />
            <T size="xs" tone="muted">
              {name}
            </T>
          </Row>
        ))}
      </Row>
    </View>
  );
}
