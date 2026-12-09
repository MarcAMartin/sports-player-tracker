import type { GameCompetitor, GameInfo, GameLog, GameOdds, PlayerDetail } from './types';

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

const signed = (n?: number) => (n == null ? '' : n > 0 ? `+${n}` : String(n));
const num = (v?: string) => (v == null || v === '' ? NaN : Number(v));

export interface BetChip {
  label: string;
  value: string;
  /** Colors the chip: went over, stayed under, or a push. */
  tone?: 'over' | 'under' | 'push';
}

/**
 * Game total vs the over/under, spread (and who covered) and, before tip-off, moneylines.
 * Works for live games too ("Over by 3 so far" / "12 to go").
 */
export function bettingLine(
  g: { state: 'pre' | 'in' | 'post'; competitors: GameCompetitor[]; odds?: GameOdds },
): BetChip[] {
  const chips: BetChip[] = [];
  const o = g.odds;
  const away = g.competitors.find((c) => c.homeAway === 'away') ?? g.competitors[0];
  const home = g.competitors.find((c) => c.homeAway === 'home') ?? g.competitors[1];
  const a = num(away?.score);
  const h = num(home?.score);
  const scored = g.state !== 'pre' && !Number.isNaN(a) && !Number.isNaN(h);
  const total = scored ? a + h : undefined;

  if (total != null) chips.push({ label: 'Total', value: String(total) });

  if (o?.overUnder != null) {
    let tone: BetChip['tone'];
    let note = '';
    if (total != null) {
      const diff = Math.round((total - o.overUnder) * 10) / 10;
      if (g.state === 'post') {
        tone = diff > 0 ? 'over' : diff < 0 ? 'under' : 'push';
        note = diff > 0 ? ` · Over by ${diff}` : diff < 0 ? ` · Under by ${-diff}` : ' · Push';
      } else {
        // Live: how far past the line, or how many more points the over needs.
        note = diff > 0 ? ` · Over by ${diff}` : ` · ${Math.floor(o.overUnder - total) + 1} to go`;
        if (diff > 0) tone = 'over';
      }
    }
    chips.push({ label: 'O/U', value: `${o.overUnder}${note}`, tone });
  }

  if (o?.spreadText) {
    let value = o.spreadText;
    let tone: BetChip['tone'];
    if (scored && o.favorite && o.spread != null) {
      const fav = away?.abbreviation === o.favorite ? away : home?.abbreviation === o.favorite ? home : undefined;
      const dog = fav === away ? home : away;
      if (fav && dog) {
        const margin = num(fav.score) - num(dog.score) - o.spread;
        const leader = margin > 0 ? fav.abbreviation : margin < 0 ? dog.abbreviation : undefined;
        if (g.state === 'post') {
          value += leader ? ` · ${leader} covered` : ' · Push';
          tone = leader ? undefined : 'push';
        } else if (leader) {
          value += ` · ${leader} covering`;
        }
      }
    }
    chips.push({ label: 'Spread', value, tone });
  }

  if (g.state === 'pre' && (o?.awayMoneyline != null || o?.homeMoneyline != null)) {
    chips.push({
      label: 'ML',
      value: [
        o.awayMoneyline != null ? `${away?.abbreviation ?? 'Away'} ${signed(o.awayMoneyline)}` : '',
        o.homeMoneyline != null ? `${home?.abbreviation ?? 'Home'} ${signed(o.homeMoneyline)}` : '',
      ]
        .filter(Boolean)
        .join(' / '),
    });
  }
  return chips;
}

/**
 * Years in the league from ESPN's "4th Season" / "Rookie" (the current season counts): "4th year", "Rookie".
 * College class years ("Senior") come back as-is.
 */
export function experienceLabel(experience?: string): string | undefined {
  if (!experience) return undefined;
  if (/rookie/i.test(experience)) return 'Rookie';
  const n = Number(experience.match(/^(\d+)/)?.[1]);
  if (!n) return experience;
  if (n === 1) return 'Rookie';
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix} year`;
}

/** Leagues whose season spans two calendar years ("2018-19"). */
const SPLIT_SEASON = new Set(['nba', 'nhl', 'eng.1']);
/** Pro leagues where a rookie season means something (not college or MLS). */
const ROOKIE_LEAGUES = new Set(['nba', 'wnba', 'nfl', 'mlb', 'nhl']);

/** The start year of the league's current (or just finished) season. */
function currentSeasonStart(league: string, now: Date): number {
  const y = now.getFullYear();
  const m = now.getMonth(); // 0 = January
  if (SPLIT_SEASON.has(league)) return m >= 7 ? y : y - 1; // NBA/NHL roll over in August
  if (league === 'nfl') return m >= 2 ? y : y - 1; // January playoffs belong to last season
  return y; // MLB, WNBA: calendar years
}

/**
 * A pro player's rookie season, e.g. "2018-19" (NBA, NHL) or "2020" (NFL, MLB, WNBA). From ESPN's debut
 * year; else counted back from "9th Season"; else the draft year. Undefined for college and soccer.
 */
export function rookieSeason(p: Pick<PlayerDetail, 'league' | 'debutYear' | 'draftYear' | 'experience'>, now = new Date()): string | undefined {
  if (!ROOKIE_LEAGUES.has(p.league)) return undefined;
  const nth = Number(p.experience?.match(/^(\d+)/)?.[1]) || (/rookie/i.test(p.experience ?? '') ? 1 : 0);
  const year = p.debutYear ?? (nth ? currentSeasonStart(p.league, now) - (nth - 1) : p.draftYear);
  if (!year) return undefined;
  return SPLIT_SEASON.has(p.league) ? `${year}-${String((year + 1) % 100).padStart(2, '0')}` : String(year);
}
