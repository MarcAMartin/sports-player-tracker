/**
 * League pages: standings tables, knockout brackets (NBA Cup, playoffs, March Madness …) and the month's schedule.
 *
 * Brackets are read from ESPN's game notes ("NBA Cup - Semifinals", "East 1st Round - Game 6",
 * "NCAA Men's Basketball Championship - West Region - Sweet 16"), so any knockout ESPN labels shows up.
 */
import type { Bracket, BracketMatchup, League, ScoreboardGame, Standings, StandingsColumn, StandingsRow } from '@player-radar/shared';
import { cached, getScoreboard } from './espn';
import { HttpError } from './errors';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const seg = encodeURIComponent;

// ---------------------------------------------------------------- standings

/** Columns per sport, by ESPN stat name. */
const COLUMNS: Record<string, StandingsColumn[]> = {
  basketball: [
    { key: 'wins', label: 'W' },
    { key: 'losses', label: 'L' },
    { key: 'winPercent', label: 'PCT' },
    { key: 'gamesBehind', label: 'GB' },
    { key: 'Last Ten Games', label: 'L10' },
    { key: 'streak', label: 'STRK' },
  ],
  football: [
    { key: 'wins', label: 'W' },
    { key: 'losses', label: 'L' },
    { key: 'ties', label: 'T' },
    { key: 'winPercent', label: 'PCT' },
    { key: 'pointsFor', label: 'PF' },
    { key: 'pointsAgainst', label: 'PA' },
    { key: 'streak', label: 'STRK' },
  ],
  hockey: [
    { key: 'gamesPlayed', label: 'GP' },
    { key: 'wins', label: 'W' },
    { key: 'losses', label: 'L' },
    { key: 'otLosses', label: 'OTL' },
    { key: 'points', label: 'PTS' },
    { key: 'streak', label: 'STRK' },
  ],
  baseball: [
    { key: 'wins', label: 'W' },
    { key: 'losses', label: 'L' },
    { key: 'winPercent', label: 'PCT' },
    { key: 'gamesBehind', label: 'GB' },
    { key: 'Last Ten Games', label: 'L10' },
    { key: 'streak', label: 'STRK' },
  ],
  soccer: [
    { key: 'gamesPlayed', label: 'GP' },
    { key: 'wins', label: 'W' },
    { key: 'ties', label: 'D' },
    { key: 'losses', label: 'L' },
    { key: 'pointDifferential', label: 'GD' },
    { key: 'points', label: 'PTS' },
  ],
};

/** Every table under a standings node (conferences hold divisions in some leagues). */
function tables(node: Json, name?: string): { name: string; entries: Json[] }[] {
  if (node?.standings?.entries) return [{ name: node.name ?? name ?? '', entries: node.standings.entries }];
  return (node?.children ?? []).flatMap((c: Json) => tables(c, c.name));
}

export async function getStandings(l: League): Promise<Standings> {
  const data = await cached(`https://site.api.espn.com/apis/v2/sports/${seg(l.sport)}/${seg(l.key)}/standings`, 15 * MINUTE);
  const columns = COLUMNS[l.sport] ?? COLUMNS.basketball;
  const groups = tables(data).map(({ name, entries }) => {
    const rows: StandingsRow[] = entries.map((e: Json) => {
      // College standings repeat each stat for home / road / conference splits: the first is the season's.
      const stat = new Map<string, string>();
      for (const s of e.stats ?? []) if (!stat.has(s.name)) stat.set(s.name, String(s.displayValue ?? ''));
      const seed = Number(stat.get('playoffSeed'));
      const rank = Number(stat.get('rank'));
      return {
        team: {
          id: String(e.team?.id),
          name: e.team?.displayName ?? e.team?.name ?? '',
          abbreviation: e.team?.abbreviation,
          logo: e.team?.logos?.[0]?.href,
          color: e.team?.color,
        },
        seed: rank > 0 ? rank : seed > 0 ? seed : undefined,
        clinch: stat.get('clincher') || undefined,
        stats: Object.fromEntries(columns.map((c) => [c.key, (stat.get(c.key) ?? '').replace(/, 0 PTS$/, '')])),
        // Kept for sorting only.
        _pct: Number(stat.get('winPercent') ?? stat.get('points') ?? 0),
      } as StandingsRow & { _pct: number };
    });
    rows.sort((a, b) => {
      const x = a as StandingsRow & { _pct: number };
      const y = b as StandingsRow & { _pct: number };
      if (x.seed && y.seed) return x.seed - y.seed;
      return y._pct - x._pct;
    });
    return { name, rows: rows.map(({ _pct, ...r }: StandingsRow & { _pct?: number }) => r) };
  });
  if (!groups.length) throw new HttpError(404, 'No standings for this league');
  return { league: l.key, season: data?.season?.displayName ?? data?.children?.[0]?.standings?.seasonDisplayName, columns, groups };
}

// ---------------------------------------------------------------- schedule

/** YYYYMM for a date, in US Eastern time (ESPN's game day). */
function etMonth(d: Date): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit' }).formatToParts(d);
  return `${p.find((x) => x.type === 'year')!.value}${p.find((x) => x.type === 'month')!.value}`;
}

function shiftMonth(ym: string, by: number): string {
  const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(4) - 1 + by, 1));
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Every game in a month, oldest first. */
export async function getLeagueMonth(l: League, month: string): Promise<ScoreboardGame[]> {
  if (!/^\d{6}$/.test(month)) throw new HttpError(400, 'month must be YYYYMM');
  const now = etMonth(new Date());
  const ttl = month === now ? 5 * MINUTE : month < now ? 60 * MINUTE : 30 * MINUTE;
  // College basketball's scoreboard shows only featured games unless asked for all of Division I.
  const extra = l.key === 'mens-college-basketball' || l.key === 'womens-college-basketball' ? '&groups=50' : l.key === 'college-football' ? '&groups=80' : '';
  const games = await getScoreboard(l.sport, l.key, month, ttl, extra);
  return games.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------- brackets

const KNOCKOUT = /quarterfinal|semifinal|final|championship|round|region|playoff|knockout|bowl|elite|sweet|four/i;
const CONFERENCE = /^(Eastern|Western|East|West|AFC|NFC|American League|National League|AL|NL)\b\s*(.*)$/;

/** "East 1st Round - Game 6" → { tournament: 'NBA Playoffs', group: 'East', round: '1st Round' }. */
export function parseNote(note: string | undefined, postseason: boolean, short: string): { tournament: string; group?: string; round: string } | null {
  if (!note) return null;
  const clean = note.replace(/\s*-\s*Game \d+$/i, '').trim();
  const parts = clean.split(/\s+-\s+/);
  if (parts.length >= 3) return { tournament: parts[0], group: parts[1], round: parts.slice(2).join(' - ') };
  if (parts.length === 2 && !postseason) return KNOCKOUT.test(parts[1]) ? { tournament: parts[0], round: parts[1] } : null;
  if (parts.length === 2) return { tournament: parts[0], round: parts[1] };
  if (postseason) {
    const m = clean.match(CONFERENCE);
    return m && m[2] ? { tournament: `${short} Playoffs`, group: m[1], round: m[2] } : { tournament: `${short} Playoffs`, round: clean };
  }
  // "NBA Cup Championship": a knockout's last round named without a dash.
  const last = clean.match(/^(.*\S)\s+(Championship|Final|Finals)$/i);
  return last ? { tournament: last[1], round: last[2] } : null;
}

/** Knockouts with a game in the last 6 weeks or still to come. */
export async function getBrackets(l: League & { short?: string }): Promise<Bracket[]> {
  const now = new Date();
  const cur = etMonth(now);
  const months = [shiftMonth(cur, -2), shiftMonth(cur, -1), cur, shiftMonth(cur, 1)];
  const extra = l.key === 'mens-college-basketball' || l.key === 'womens-college-basketball' ? '&groups=100' : '';
  const lists = await Promise.all(
    months.map((m) => getScoreboard(l.sport, l.key, m, m === cur ? 10 * MINUTE : 60 * MINUTE, extra).catch(() => [] as ScoreboardGame[])),
  );
  const seen = new Set<string>();
  const games = lists.flat().filter((g) => (seen.has(g.eventId) ? false : (seen.add(g.eventId), true)));
  const short = l.short ?? l.key.toUpperCase();

  type Acc = { name: string; last: number; real: boolean; groups: Map<string, Map<string, { first: number; matchups: Map<string, BracketMatchup> }>> };
  const tours = new Map<string, Acc>();
  for (const g of games.sort((a, b) => a.date.localeCompare(b.date))) {
    const p = parseNote(g.note, !!g.postseason, short);
    if (!p) continue;
    const t = tours.get(p.tournament) ?? { name: p.tournament, last: 0, real: false, groups: new Map() };
    // ESPN posts placeholder games (TBD vs TBD, negative ids) weeks ahead; a knockout counts once a real team is in it.
    if (g.competitors.some((c) => c.id && !c.id.startsWith('-') && c.abbreviation !== 'TBD')) t.real = true;
    tours.set(p.tournament, t);
    t.last = Math.max(t.last, new Date(g.date).getTime());
    const group = t.groups.get(p.group ?? '') ?? new Map();
    t.groups.set(p.group ?? '', group);
    const round = group.get(p.round) ?? { first: new Date(g.date).getTime(), matchups: new Map() };
    group.set(p.round, round);
    const key = g.competitors.map((c) => c.id).sort().join('-') || g.eventId;
    const m: BracketMatchup = round.matchups.get(key) ?? { id: key, teams: g.competitors, games: [] };
    m.games.push(g);
    // The latest game carries the latest record, score and series count.
    m.teams = g.competitors;
    if (g.series) {
      m.wins = g.series.wins;
      m.summary = g.series.summary;
      if (g.series.completed) {
        const [a, b] = Object.entries(g.series.wins).sort((x, y) => y[1] - x[1]);
        m.winnerId = a && (!b || a[1] > b[1]) ? a[0] : undefined;
      }
    } else if (g.state === 'post') {
      m.winnerId = g.competitors.find((c) => c.winner)?.id;
    }
    round.matchups.set(key, m);
  }

  return [...tours.values()]
    .filter((t) => t.real && t.last > now.getTime() - 42 * DAY)
    .sort((a, b) => b.last - a.last)
    .map((t) => ({
      name: t.name,
      // Named groups (conferences, regions) first, then the rounds that bring them together.
      groups: [...t.groups.entries()]
        .sort(([a], [b]) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || a.localeCompare(b))
        .map(([name, rounds]) => ({
          name: name || undefined,
          rounds: [...rounds.entries()].sort((a, b) => a[1].first - b[1].first).map(([rname, r]) => ({ name: rname, matchups: [...r.matchups.values()] })),
        })),
    }));
}
