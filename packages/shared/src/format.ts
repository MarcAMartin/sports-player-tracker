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
