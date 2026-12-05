import type { GameInfo, GameLog } from './types';

export function formatGameDate(iso: string | undefined, withTime = false): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' };
  if (withTime) Object.assign(opts, { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleString(undefined, opts);
}

export function timeAgo(iso: string | undefined, now = Date.now()): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(t).toLocaleDateString();
}

/** "PHI @ ATL · Final 98-107" style one-liner for a game card. */
export function describeGame(game: GameInfo): string {
  const [a, b] = game.competitors;
  if (game.state === 'post' && a && b) {
    return `${game.shortName ?? game.name} · ${game.statusText ?? 'Final'} ${a.score ?? ''}-${b.score ?? ''}`.trim();
  }
  if (game.state === 'in') return `${game.shortName ?? game.name} · ${game.statusText ?? 'Live'}`;
  return `${game.shortName ?? game.name} · ${formatGameDate(game.date, true)}`;
}

/** Pick the most interesting stat column of a game log to chart (points, yards, goals...). */
export function primaryStatIndex(log: Pick<GameLog, 'labels' | 'names'>): number {
  const preferences = ['points', 'PTS', 'passingYards', 'rushingYards', 'receivingYards', 'goals', 'G', 'hits', 'H', 'strikeouts', 'YDS'];
  for (const p of preferences) {
    const idx = log.names.indexOf(p);
    if (idx >= 0) return idx;
    const li = log.labels.indexOf(p);
    if (li >= 0) return li;
  }
  return Math.max(0, log.labels.length - 1);
}

const BOX_SCORE = ['PTS', 'REB', 'AST', 'YDS', 'TD', 'CMP', 'CAR', 'REC', 'G', 'A', 'H', 'HR', 'RBI', 'K', 'SOG', 'SV', 'SHOT'];

/** The handful of box-score columns worth showing for one game (points/rebounds, yards/TDs, goals...). */
export function boxScore(labels: string[] = [], values: string[] = [], max = 4): { label: string; value: string }[] {
  const picks = BOX_SCORE.map((w) => labels.indexOf(w)).filter((i) => i >= 0 && values[i] != null);
  const idx = picks.length ? picks.slice(0, max) : labels.slice(0, max).map((_, i) => i);
  return idx.map((i) => ({ label: labels[i], value: values[i] }));
}

/** "Today", "Yesterday", or "Mon, Dec 1" - for grouping timeline events by day. */
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff === -1) return 'Tomorrow';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export function groupByDay<T extends { date: string }>(items: T[]): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const day = dayLabel(item.date);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

const LIVE_COLS = [
  'PTS', 'REB', 'AST', 'FG', '3PT', 'STL', 'BLK', 'MIN', // basketball
  'C/ATT', 'CAR', 'REC', 'YDS', 'TD', 'INT', 'SACKS', 'TOT', // football
  'H-AB', 'R', 'H', 'HR', 'RBI', 'BB', 'IP', 'ER', 'K', // baseball
  'G', 'A', 'SOG', 'SV', 'TOI', 'SH', 'ST', // hockey / soccer
];

/** The columns worth showing for a live / today stat line, in a sensible order. */
export function liveLine(labels: string[] = [], values: string[] = [], max = 6): { label: string; value: string }[] {
  const picks = LIVE_COLS.map((w) => labels.indexOf(w)).filter((i) => i >= 0 && values[i] != null && values[i] !== '');
  const idx = picks.length ? picks.slice(0, max) : labels.slice(0, max).map((_, i) => i);
  return idx.map((i) => ({ label: labels[i], value: values[i] }));
}
