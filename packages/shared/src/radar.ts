import type { StatTable } from './types';

export interface RadarAxis {
  label: string;
  displayName: string;
  /** Raw values for each compared series, in series order. */
  raw: number[];
  /** Values scaled 0..1 against the axis maximum. */
  scaled: number[];
}

export interface RadarData {
  series: string[];
  axes: RadarAxis[];
}

/** Rate-style stats (averages, percentages, ratings) can be compared across seasons; totals cannot. */
function isRateStat(name: string, label: string): boolean {
  return (
    /^avg/i.test(name) ||
    /pct$/i.test(name) ||
    /percent/i.test(name) ||
    /rating/i.test(name) ||
    /average/i.test(name) ||
    /^(AVG|OBP|SLG|OPS|ERA|WHIP|RTG|QBR)$/.test(label) ||
    label.endsWith('%')
  );
}

/** Lower is better for these, so they are inverted to keep "bigger shape = better" true. */
const LOWER_IS_BETTER = /^(avgTurnovers|avgFouls|ERA|WHIP|era|whip|interceptionPct)$/;

export function parseStat(value: string | undefined): number {
  if (value == null) return NaN;
  const n = parseFloat(value.replace(/,/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Build radar-chart data comparing splits of a player's stat table (e.g. this season vs career).
 * Returns null when there are fewer than 3 comparable axes.
 */
export function buildRadar(table: StatTable | undefined, maxAxes = 8): RadarData | null {
  if (!table || table.rows.length === 0) return null;
  const preferred = ['Regular Season', 'Career'];
  let rows = preferred
    .map((p) => table.rows.find((r) => r.name.toLowerCase().includes(p.toLowerCase())))
    .filter((r): r is StatTable['rows'][number] => !!r);
  if (rows.length < 2) rows = table.rows.slice(0, 2);
  if (rows.length === 0) return null;

  const axes: RadarAxis[] = [];
  const seen = new Set<string>();
  table.names.forEach((name, i) => {
    const label = table.labels[i] ?? name;
    if (!isRateStat(name, label) || seen.has(label)) return;
    const raw = rows.map((r) => parseStat(r.values[i]));
    if (raw.some((v) => !Number.isFinite(v))) return;
    if (raw.every((v) => v === 0)) return;
    seen.add(label);
    const invert = LOWER_IS_BETTER.test(name) || LOWER_IS_BETTER.test(label);
    const max = Math.max(...raw) * 1.15;
    const min = Math.min(...raw);
    const scaled = raw.map((v) => {
      if (invert) {
        // Best (lowest) value reaches the outer ring; worst lands proportionally inward.
        return max === 0 ? 0 : Math.max(0.1, Math.min(1, (min / v) * 0.87));
      }
      return max === 0 ? 0 : v / max;
    });
    axes.push({ label, displayName: table.displayNames[i] ?? label, raw, scaled });
  });

  if (axes.length < 3) return null;
  return { series: rows.map((r) => r.name), axes: axes.slice(0, maxAxes) };
}

/** Convert scaled values into SVG polygon points around (cx, cy). Axis 0 points straight up. */
export function radarPolygon(values: number[], cx: number, cy: number, radius: number): string {
  return radarVertices(values, cx, cy, radius)
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
}

export function radarVertices(
  values: number[],
  cx: number,
  cy: number,
  radius: number,
): [number, number][] {
  const n = values.length;
  return values.map((v, i) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [cx + Math.cos(angle) * radius * v, cy + Math.sin(angle) * radius * v];
  });
}
