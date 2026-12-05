import { buildRadar, radarPolygon, radarVertices, type StatTable } from "@player-radar/shared";

// CSS variables, so the chart follows the light/dark theme.
const SERIES_COLORS = ["var(--accent)", "var(--accent2)"];

/** "Season vs Career" radar - the signature visual of StatLine. */
export function RadarChart({ stats, size = 300 }: { stats?: StatTable; size?: number }) {
  const data = buildRadar(stats);
  if (!data) return null;
  const pad = 46;
  const c = size / 2;
  const r = c - pad;
  const n = data.axes.length;
  const rings = [0.25, 0.5, 0.75, 1];

  return (
    <figure className="radar">
      <svg viewBox={`0 0 ${size} ${size}`} width="100%" role="img" aria-label="Season versus career radar chart">
        {rings.map((ring) => (
          <polygon key={ring} points={radarPolygon(Array(n).fill(ring), c, c, r)} className="radar-ring" />
        ))}
        {radarVertices(Array(n).fill(1), c, c, r).map(([x, y], i) => (
          <line key={i} x1={c} y1={c} x2={x} y2={y} className="radar-spoke" />
        ))}
        {data.series
          .map((_, s) => s)
          .reverse()
          .map((s) => (
            <polygon
              key={s}
              points={radarPolygon(data.axes.map((a) => a.scaled[s]), c, c, r)}
              style={{ fill: SERIES_COLORS[s], stroke: SERIES_COLORS[s] }}
              fillOpacity={s === 0 ? 0.28 : 0.12}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ))}
        {radarVertices(data.axes.map((a) => a.scaled[0]), c, c, r).map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={3} style={{ fill: SERIES_COLORS[0] }} />
        ))}
        {radarVertices(Array(n).fill(1.2), c, c, r).map(([x, y], i) => (
          <text
            key={i}
            x={x}
            y={y}
            className="radar-label"
            textAnchor={Math.abs(x - c) < 4 ? "middle" : x > c ? "start" : "end"}
            dominantBaseline="middle"
          >
            <title>{data.axes[i].displayName}</title>
            {data.axes[i].label}
          </text>
        ))}
      </svg>
      <figcaption className="legend">
        {data.series.map((s, i) => (
          <span key={s}>
            <i style={{ background: SERIES_COLORS[i] }} />
            {s}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
