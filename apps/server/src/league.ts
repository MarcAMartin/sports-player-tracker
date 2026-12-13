/**
 * League pages: standings tables, knockout brackets (NBA Cup, playoffs, March Madness …) and the month's schedule.
 *
 * Brackets are read from ESPN's game notes ("NBA Cup - Semifinals", "East 1st Round - Game 6",
 * "NCAA Men's Basketball Championship - West Region - Sweet 16"), so any knockout ESPN labels shows up.
 */
import type { Bracket, BracketMatchup, League, ScoreboardGame, Standings, StandingsColumn, StandingsRow } from '@player-radar/shared';
import { cached, getScoreboard } from './espn';
import { cbbStandings, isCbb } from './college-baseball';
import { aaStandings, isAA } from './milb';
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

/** College tables lead with the conference record, then the overall one. */
const COLLEGE_COLUMNS: Record<string, StandingsColumn[]> = {
  baseball: [
    { key: 'overall', label: 'OVR' },
    { key: 'winPercent', label: 'PCT' },
    { key: 'pointsFor', label: 'RS' },
    { key: 'pointsAgainst', label: 'RA' },
    { key: 'pointDifferential', label: 'DIFF' },
    { key: 'streak', label: 'STRK' },
  ],
  basketball: [
    { key: 'vs. Conf.', label: 'CONF' },
    { key: 'overall', label: 'OVR' },
    { key: 'winPercent', label: 'PCT' },
    { key: 'Home', label: 'HOME' },
    { key: 'Road', label: 'AWAY' },
    { key: 'streak', label: 'STRK' },
  ],
  football: [
    { key: 'vs. Conf.', label: 'CONF' },
    { key: 'overall', label: 'OVR' },
    { key: 'pointsFor', label: 'PF' },
    { key: 'pointsAgainst', label: 'PA' },
    { key: 'streak', label: 'STRK' },
  ],
};

/** Every table under a standings node (conferences hold divisions in some leagues), with its top-level group's id. */
function tables(node: Json, name?: string, conf?: string): { name: string; conferenceId?: string; entries: Json[] }[] {
  if (node?.standings?.entries) return [{ name: node.name ?? name ?? '', conferenceId: conf, entries: node.standings.entries }];
  return (node?.children ?? []).flatMap((c: Json) => tables(c, c.name, conf ?? (c.id != null ? String(c.id) : undefined)));
}

/** Chip labels for college conferences. */
const CONF_SHORT: Record<string, string> = {
  'Atlantic Coast': 'ACC',
  Southeastern: 'SEC',
  'Mid-American': 'MAC',
  'Mid-Eastern Athletic': 'MEAC',
  'Southwestern Athletic': 'SWAC',
  'Coastal Athletic Association': 'CAA',
  'Conference USA': 'C-USA',
  'Atlantic Sun': 'ASUN',
  'Atlantic 10': 'A-10',
  'Missouri Valley': 'MVC',
  'West Coast': 'WCC',
  'Ohio Valley': 'OVC',
  'United Athletic': 'UAC',
  'Mountain West': 'MWC',
  'FBS Independents': 'Independents',
  'Big 10': 'Big Ten',
  American: 'AAC',
  'Northeast': 'NEC',
};
const confShort = (name: string) => {
  const base = name.replace(/ Conference$/, '');
  return CONF_SHORT[base] ?? base;
};

const isCollege = (l: League) => l.key.includes('college');

/** The first poll ESPN lists (AP Top 25). */
async function getPoll(l: League): Promise<Standings['poll']> {
  const data = await cached(`https://site.api.espn.com/apis/site/v2/sports/${seg(l.sport)}/${seg(l.key)}/rankings`, 60 * MINUTE);
  const r = data?.rankings?.[0];
  if (!r?.ranks?.length) return undefined;
  return {
    name: r.name ?? 'Top 25',
    rows: r.ranks.map((x: Json) => ({
      rank: Number(x.current),
      previous: Number(x.previous) || undefined,
      team: {
        id: String(x.team?.id),
        name: [x.team?.location, x.team?.name].filter(Boolean).join(' '),
        abbreviation: x.team?.abbreviation,
        logo: x.team?.logos?.[0]?.href ?? x.team?.logo,
        color: x.team?.color,
      },
      record: x.recordSummary,
      points: x.points != null ? Number(x.points) : undefined,
      firstPlaceVotes: Number(x.firstPlaceVotes) || undefined,
    })),
  };
}


/** Leagues whose standings also come by division. */
const DIVISION_LEAGUES = new Set(['nfl']);

export async function getStandings(l: League): Promise<Standings> {
  if (isAA(l.key)) return aaStandings();
  // College baseball splits by conference only when asked, and is empty between seasons (then: last season's).
  const data = isCbb(l.key)
    ? await cbbStandings()
    : await cached(`https://site.api.espn.com/apis/v2/sports/${seg(l.sport)}/${seg(l.key)}/standings`, 15 * MINUTE);
  const college = isCollege(l);
  const columns = (college && COLLEGE_COLUMNS[l.sport]) || COLUMNS[l.sport] || COLUMNS.basketball;
  const toGroups = (d: Json, byRecord = false) => tables(d).map(({ name, conferenceId, entries }) => {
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
        // College baseball's "position" is a national one, not the conference place: order by win percentage instead.
        seed: isCbb(l.key) ? undefined : rank > 0 ? rank : seed > 0 ? seed : undefined,
        clinch: stat.get('clincher') || undefined,
        stats: Object.fromEntries(columns.map((c) => [c.key, (stat.get(c.key) ?? '').replace(/, 0 PTS$/, '')])),
        // Kept for sorting only.
        _pct: Number(stat.get('winPercent') ?? stat.get('points') ?? 0),
      } as StandingsRow & { _pct: number };
    });
    rows.sort((a, b) => {
      const x = a as StandingsRow & { _pct: number };
      const y = b as StandingsRow & { _pct: number };
      // Division tables order by record (the seeds are conference-wide), ties by seed.
      if (byRecord && x._pct !== y._pct) return y._pct - x._pct;
      if (x.seed && y.seed) return x.seed - y.seed;
      return y._pct - x._pct;
    });
    const out = rows.map(({ _pct, ...r }: StandingsRow & { _pct?: number }) => r);
    if (isCbb(l.key) || byRecord) out.forEach((r, i) => (r.seed = i + 1));
    return { name, conferenceId: college ? conferenceId : undefined, rows: out };
  });
  const groups = toGroups(data);
  // NFL: the division tables too (AFC East …), for the Conference / Division switch.
  const divisions = DIVISION_LEAGUES.has(l.key)
    ? await cached(`https://site.api.espn.com/apis/v2/sports/${seg(l.sport)}/${seg(l.key)}/standings?level=3`, 15 * MINUTE)
        .then((d) => toGroups(d, true))
        .catch(() => undefined)
    : undefined;
  if (!groups.length) throw new HttpError(404, 'No standings for this league');
  const conferences = college
    ? (data?.children ?? []).map((c: Json) => ({ id: String(c.id), name: c.name ?? '', short: confShort(c.name ?? '') }))
    : undefined;
  const poll = college ? await getPoll(l).catch(() => undefined) : undefined;
  return { league: l.key, season: data?.season?.displayName ?? data?.children?.[0]?.standings?.seasonDisplayName, columns, groups, divisions: divisions?.length ? divisions : undefined, conferences, poll };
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
  // MLS: "Eastern Conference Playoffs - Round One" → one playoff bracket with an Eastern side.
  const confPlayoffs = parts.length === 2 && postseason ? parts[0].match(/^(Eastern|Western) Conference Playoffs$/) : null;
  if (confPlayoffs) return { tournament: `${short} Cup Playoffs`, group: `${confPlayoffs[1]} Conference`, round: parts[1] };
  if (parts.length === 2) return { tournament: parts[0], round: parts[1] };
  if (postseason && /^MLS Cup$/i.test(clean)) return { tournament: `${short} Cup Playoffs`, round: 'MLS Cup' };
  if (postseason) {
    const m = clean.match(CONFERENCE);
    return m && m[2] ? { tournament: `${short} Playoffs`, group: m[1], round: m[2] } : { tournament: `${short} Playoffs`, round: clean };
  }
  // "NBA Cup Championship": a knockout's last round named without a dash.
  const last = clean.match(/^(.*\S)\s+(Championship|Final|Finals)$/i);
  return last ? { tournament: last[1], round: last[2] } : null;
}

/**
 * College football's postseason: the Playoff (rounds played at bowls), the other bowls, and conference title games.
 * "College Football Playoff Quarterfinal at the Goodyear Cotton Bowl Classic" → Playoff / Quarterfinal / "Cotton Bowl Classic".
 */
export function cfbNote(note: string | undefined, postseason: boolean): { tournament: string; round: string; label?: string } | null {
  if (!note) return null;
  const cfp = note.match(/College Football Playoff\s+(First Round|Quarterfinal|Semifinal|National Championship)(?:\s+Game)?(?:\s+at the\s+(.*?))?(?:\s+Presented by.*)?$/i);
  if (cfp) {
    const bowl = cfp[2]?.replace(/\s+Presented by.*$/i, '').replace(/^(Goodyear|Chick-fil-A|Capital One|Allstate|Vrbo|Playstation|Prudential)\s+/i, '');
    return { tournament: 'College Football Playoff', round: cfp[1].replace(/^National /i, ''), label: bowl };
  }
  if (postseason && /bowl|classic/i.test(note)) return { tournament: 'Bowl Games', round: 'Bowls', label: note };
  const conf = note.match(/^(.*\S)\s+Championship(?: Game)?$/i);
  if (conf && !postseason) return { tournament: 'Conference Championships', round: 'Championship Games', label: conf[1].replace(/^Edward Jones\s+/i, '') };
  return null;
}

/** Knockouts with a game in the last 6 weeks or still to come. */
export async function getBrackets(l: League & { short?: string }): Promise<Bracket[]> {
  const now = new Date();
  const cur = etMonth(now);
  const months = [shiftMonth(cur, -2), shiftMonth(cur, -1), cur, shiftMonth(cur, 1)];
  const extra = l.key === 'mens-college-basketball' || l.key === 'womens-college-basketball' ? '&groups=100' : l.key === 'college-football' ? '&groups=80' : '';
  const lists = await Promise.all(
    months.map((m) => getScoreboard(l.sport, l.key, m, m === cur ? 10 * MINUTE : 60 * MINUTE, extra).catch(() => [] as ScoreboardGame[])),
  );
  const seen = new Set<string>();
  const games = lists.flat().filter((g) => (seen.has(g.eventId) ? false : (seen.add(g.eventId), true)));
  const short = l.short ?? l.key.toUpperCase();

  type Acc = { name: string; last: number; real: boolean; confs: Set<string>; ranked: boolean; groups: Map<string, Map<string, { first: number; matchups: Map<string, BracketMatchup> }>> };
  const tours = new Map<string, Acc>();
  for (const g of games.sort((a, b) => a.date.localeCompare(b.date))) {
    const p: { tournament: string; group?: string; round: string; label?: string } | null =
      l.key === 'college-football' ? cfbNote(g.note, !!g.postseason) : parseNote(g.note, !!g.postseason, short);
    if (!p) continue;
    const t = tours.get(p.tournament) ?? { name: p.tournament, last: 0, real: false, confs: new Set<string>(), ranked: false, groups: new Map() };
    // ESPN posts placeholder games (TBD vs TBD, negative ids) weeks ahead; a knockout counts once a real team is in it.
    if (g.competitors.some((c) => c.id && !c.id.startsWith('-') && c.abbreviation !== 'TBD')) t.real = true;
    tours.set(p.tournament, t);
    for (const c of g.competitors) {
      if (c.conferenceId) t.confs.add(c.conferenceId);
      if (c.rank) t.ranked = true;
    }
    t.last = Math.max(t.last, new Date(g.date).getTime());
    const group = t.groups.get(p.group ?? '') ?? new Map();
    t.groups.set(p.group ?? '', group);
    const round = group.get(p.round) ?? { first: new Date(g.date).getTime(), matchups: new Map() };
    group.set(p.round, round);
    // Games still waiting on a team (TBD) are their own matchup, or two semifinals would merge.
    const tbd = g.competitors.some((c) => !c.id || c.id.startsWith('-'));
    const key = (!tbd && g.competitors.map((c) => c.id).sort().join('-')) || g.eventId;
    const m: BracketMatchup = round.matchups.get(key) ?? { id: key, label: p.label, teams: g.competitors, games: [] };
    m.games.push(g);
    // The latest game carries the latest record, score and series count.
    m.teams = g.competitors;
    // MLS sends an empty series (no wins, no summary): treat it as none.
    const series = g.series && (g.series.summary || Object.values(g.series.wins).some((w) => w > 0)) ? g.series : undefined;
    if (series) {
      m.wins = series.wins;
      m.summary = series.summary;
      if (series.completed) {
        const [a, b] = Object.entries(series.wins).sort((x, y) => y[1] - x[1]);
        m.winnerId = a && (!b || a[1] > b[1]) ? a[0] : undefined;
      }
    } else if (g.state === 'post') {
      m.winnerId = g.competitors.find((c) => c.winner)?.id;
    }
    // Best-of-three without ESPN series data (MLS round one): count the games, first to two wins takes it.
    if (!series && m.games.length > 1) {
      const tally = new Map<string, number>();
      for (const x of m.games) {
        const w = x.state === 'post' ? x.competitors.find((c) => c.winner)?.id : undefined;
        if (w) tally.set(w, (tally.get(w) ?? 0) + 1);
      }
      const [top, second] = [...tally.entries()].sort((a, b) => b[1] - a[1]);
      m.wins = Object.fromEntries(m.teams.map((t) => [t.id ?? '', tally.get(t.id ?? '') ?? 0]));
      const lead = top && top[1] > (second?.[1] ?? 0) ? m.teams.find((t) => t.id === top[0])?.abbreviation : undefined;
      const score = `${top?.[1] ?? 0}-${second?.[1] ?? 0}`;
      m.winnerId = top && top[1] >= 2 ? top[0] : undefined;
      m.summary = m.winnerId ? `${lead} win series ${score}` : lead ? `${lead} leads series ${score}` : `Series tied ${score}`;
    }
    round.matchups.set(key, m);
  }

  return [...tours.values()]
    .filter((t) => t.real && t.last > now.getTime() - 42 * DAY)
    .sort((a, b) => b.last - a.last)
    .map((t) => ({
      name: t.name,
      conferenceIds: t.confs.size ? [...t.confs] : undefined,
      ranked: t.ranked || undefined,
      // Named groups (conferences, regions) first, then the rounds that bring them together.
      groups: [...t.groups.entries()]
        .sort(([a], [b]) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || a.localeCompare(b))
        .map(([name, rounds]) => ({
          name: name || undefined,
          rounds: [...rounds.entries()].sort((a, b) => a[1].first - b[1].first).map(([rname, r]) => ({ name: rname, matchups: [...r.matchups.values()] })),
        })),
    }));
}
