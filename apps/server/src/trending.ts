/**
 * Trending players: the week's top 25, per league or across all of them.
 *
 * Score (TRENDING_FORMULA in @player-radar/shared):
 *   85% production: each player's summed box-score impact over the last 7 days of finished games,
 *       0-100 against the league's best week (impact per game is sport-specific, see `impact`).
 *   15% buzz: ESPN news stories that tag the player in that window, 3+ stories = full marks.
 *   In the all-leagues list, college, WNBA and soccer leagues are weighted a little lower (LEAGUE_WEIGHT).
 *
 * Cost: per league, one scoreboard per day (7) + one news feed + one summary per finished game.
 * Finished games never change, so summaries are cached for a day; each league's board is rebuilt at most
 * every 20 minutes and served stale while it rebuilds, so a request never waits on the fan-out after the first.
 */
import {
  LEAGUES,
  fantasyPoints,
  findLeague,
  type BoxScore,
  type League,
  type PlayerSummary,
  type TeamRef,
  type TodayStatLine,
  type TrendingBoard,
  type TrendingPlayer,
  type TrendingStat,
} from '@player-radar/shared';
import { TtlCache } from './cache';
import { SITE, cached, getJson, toBoxScore } from './espn';

const MINUTE = 60_000;
const DAYS = 7;
const TOP = 25;
const FRESH_MS = 20 * MINUTE;
const PRODUCTION = 0.85;
const BUZZ = 0.15;
const FULL_BUZZ_STORIES = 3;

/** All-leagues weighting: the big pro leagues lead, others count a little less. */
const LEAGUE_WEIGHT: Record<string, number> = {
  nba: 1,
  nfl: 1,
  mlb: 1,
  nhl: 0.95,
  wnba: 0.9,
  'eng.1': 0.9,
  'usa.1': 0.85,
  'mens-college-basketball': 0.85,
  'womens-college-basketball': 0.8,
  'college-football': 0.85,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const seg = encodeURIComponent;

/** Finished games' summaries (they don't change). Kept apart from the shared 500-entry cache. */
const summaries = new TtlCache(3000);

// ---------------------------------------------------------------- per-game impact

/** One player's lines in one game, keyed "category|label" (category is '' for single-table sports). */
type Line = Map<string, string>;

const n = (v: string | undefined): number => {
  const x = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(x) ? x : 0;
};
/** "14-24" / "19/29" → [14, 24] */
const pair = (v: string | undefined): [number, number] => {
  const m = String(v ?? '').match(/^(\d+)\s*[-/]\s*(\d+)$/);
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
};
/** Baseball innings "6.1" = 6⅓. */
const innings = (v: string | undefined): number => {
  const x = n(v);
  const whole = Math.trunc(x);
  return whole + (Math.round((x - whole) * 10) / 3);
};
const get = (line: Line, cat: string, label: string) => line.get(`${cat}|${label}`);

/**
 * Box-score impact of one game, by sport. Basketball is Hollinger's game score; football is PPR fantasy
 * points plus IDP-style defense; hockey, baseball and soccer use common daily-fantasy weights.
 */
export function impact(sport: string, line: Line, won?: boolean): number {
  switch (sport) {
    case 'basketball': {
      const [fgm, fga] = pair(get(line, '', 'FG'));
      const [ftm, fta] = pair(get(line, '', 'FT'));
      const g = (l: string) => n(get(line, '', l));
      return (
        g('PTS') + 0.4 * fgm - 0.7 * fga - 0.4 * (fta - ftm) + 0.7 * g('OREB') + 0.3 * g('DREB') + g('STL') + 0.7 * g('AST') + 0.7 * g('BLK') - 0.4 * g('PF') - g('TO')
      );
    }
    case 'football': {
      const lines: TodayStatLine[] = [];
      const byCat = new Map<string, { labels: string[]; values: string[] }>();
      for (const [k, v] of line) {
        const [cat, label] = k.split('|');
        const row = byCat.get(cat) ?? { labels: [], values: [] };
        row.labels.push(label);
        row.values.push(v);
        byCat.set(cat, row);
      }
      for (const [category, row] of byCat) lines.push({ category, ...row });
      const fantasy = fantasyPoints(lines)?.ppr ?? 0;
      const d = (l: string) => n(get(line, 'Defensive', l));
      const defense = d('TOT') + 4 * d('SACKS') + 1.5 * d('PD') + 6 * d('TD') + 5 * n(get(line, 'Interceptions', 'INT')) + 6 * n(get(line, 'Interceptions', 'TD'));
      return fantasy + defense;
    }
    case 'hockey': {
      for (const cat of ['Goalies', '']) {
        if (line.has(`${cat}|SV`) && line.has(`${cat}|GA`)) {
          const ga = n(get(line, cat, 'GA'));
          const toi = get(line, cat, 'TOI') ?? '';
          const full = n(toi.split(':')[0]) >= 55;
          return 0.7 * n(get(line, cat, 'SV')) - 3.5 * ga + (won ? 6 : 0) + (ga === 0 && full ? 4 : 0);
        }
      }
      let best = 0;
      for (const cat of ['Forwards', 'Defenses', 'Skaters', '']) {
        if (!line.has(`${cat}|G`)) continue;
        const g = (l: string) => n(get(line, cat, l));
        // ESPN's S is shots on goal; its SOG column is shootout goals.
        best = Math.max(best, 8.5 * g('G') + 5 * g('A') + 1.5 * g('S') + 1.3 * g('BS'));
      }
      return best;
    }
    case 'baseball': {
      const b = (l: string) => n(get(line, 'Batting', l));
      const batting = 3 * b('H') + 7 * b('HR') + 2 * b('R') + 2 * b('RBI') + 2 * b('BB');
      const p = (l: string) => n(get(line, 'Pitching', l));
      const pitching = line.has('Pitching|IP')
        ? 2.25 * innings(get(line, 'Pitching', 'IP')) + 2 * p('K') - 2 * p('ER') - 0.6 * p('H') - 0.6 * p('BB')
        : 0;
      return batting + pitching;
    }
    case 'soccer': {
      const g = (l: string) => n(get(line, '', l));
      return 10 * g('G') + 6 * g('A') + 2 * g('SV');
    }
    default:
      return 0;
  }
}

// ---------------------------------------------------------------- week totals → key stats

interface Week {
  player: PlayerSummary;
  games: number;
  production: number;
  /** Summed numbers per "category|label"; made-attempt pairs as "…|FG:m" and "…|FG:a". */
  totals: Map<string, number>;
  /** Latest game date seen, to keep the newest team. */
  last: string;
  wins: number;
  losses: number;
}

function addTotals(week: Week, line: Line) {
  for (const [k, v] of line) {
    if (/^\d+\s*[-/]\s*\d+$/.test(v)) {
      const [m, a] = pair(v);
      week.totals.set(`${k}:m`, (week.totals.get(`${k}:m`) ?? 0) + m);
      week.totals.set(`${k}:a`, (week.totals.get(`${k}:a`) ?? 0) + a);
    } else if (k.endsWith('|IP')) {
      week.totals.set(k, (week.totals.get(k) ?? 0) + innings(v));
    } else {
      week.totals.set(k, (week.totals.get(k) ?? 0) + n(v));
    }
  }
}

const fix = (x: number, d = 1) => x.toFixed(d);
const avg = (x: number) => x.toFixed(3).replace(/^0/, '');

/** The week's key stats for a row, by sport (per-game averages in basketball, totals elsewhere). */
export function keyStats(sport: string, w: Pick<Week, 'games' | 'totals' | 'wins' | 'losses' | 'production'>): TrendingStat[] {
  const t = (k: string) => w.totals.get(k) ?? 0;
  const has = (k: string) => w.totals.has(k);
  const out: TrendingStat[] = [];
  const add = (label: string, value: string) => out.push({ label, value });
  switch (sport) {
    case 'basketball': {
      const pg = (k: string) => fix(t(`|${k}`) / Math.max(1, w.games));
      add('PPG', pg('PTS'));
      add('RPG', pg('REB'));
      add('APG', pg('AST'));
      const att = t('|FG:a');
      if (att) add('FG%', fix((100 * t('|FG:m')) / att));
      break;
    }
    case 'football': {
      const passYds = t('Passing|YDS');
      const rushYds = t('Rushing|YDS');
      const recYds = t('Receiving|YDS');
      const tds = t('Passing|TD') + t('Rushing|TD') + t('Receiving|TD') + t('Kick Returns|TD') + t('Punt Returns|TD');
      if (passYds) add('PASS YDS', String(passYds));
      if (rushYds >= 20 || (rushYds && !passYds)) add('RUSH YDS', String(rushYds));
      if (t('Receiving|REC')) {
        add('REC', String(t('Receiving|REC')));
        if (!passYds) add('REC YDS', String(recYds));
      }
      if (tds) add('TD', String(tds));
      if (t('Passing|INT')) add('INT', String(t('Passing|INT')));
      if (!out.length) {
        if (has('Defensive|TOT')) add('TKL', String(t('Defensive|TOT')));
        if (t('Defensive|SACKS')) add('SACKS', String(t('Defensive|SACKS')));
        if (t('Interceptions|INT')) add('INT', String(t('Interceptions|INT')));
        if (t('Defensive|PD')) add('PD', String(t('Defensive|PD')));
        if (t('Kicking|PTS')) add('PTS', String(t('Kicking|PTS')));
      } else {
        out.splice(3);
        add('FPTS', fix(w.production));
      }
      break;
    }
    case 'hockey': {
      const goalie = ['Goalies', ''].find((c) => has(`${c}|SV`) && has(`${c}|GA`));
      if (goalie !== undefined) {
        const sv = t(`${goalie}|SV`);
        const sa = t(`${goalie}|SA`) || sv + t(`${goalie}|GA`);
        add('W-L', `${w.wins}-${w.losses}`);
        if (sa) add('SV%', avg(sv / sa));
        add('SV', String(sv));
        add('GA', String(t(`${goalie}|GA`)));
      } else {
        const sum = (l: string) => ['Forwards', 'Defenses', 'Skaters', ''].reduce((s, c) => s + t(`${c}|${l}`), 0);
        add('G', String(sum('G')));
        add('A', String(sum('A')));
        add('PTS', String(sum('G') + sum('A')));
        add('SOG', String(sum('S')));
      }
      break;
    }
    case 'baseball': {
      if (t('Pitching|IP')) {
        const ip = t('Pitching|IP');
        const whole = Math.trunc(ip + 1e-9);
        add('IP', `${whole}.${Math.round((ip - whole) * 3)}`);
        add('K', String(t('Pitching|K')));
        add('ERA', fix((9 * t('Pitching|ER')) / ip, 2));
      }
      if (t('Batting|AB')) {
        add('AVG', avg(t('Batting|H') / t('Batting|AB')));
        add('HR', String(t('Batting|HR')));
        add('RBI', String(t('Batting|RBI')));
      }
      break;
    }
    case 'soccer': {
      if (t('|SV') || (has('|GA') && !t('|G') && !t('|A'))) {
        add('SV', String(t('|SV')));
        add('GA', String(t('|GA')));
      } else {
        add('G', String(t('|G')));
        add('A', String(t('|A')));
      }
      break;
    }
  }
  return out.slice(0, 4);
}

// ---------------------------------------------------------------- one league's week

interface LeagueWeek {
  league: string;
  from: string;
  to: string;
  updated: string;
  /** Every player who played, scored, best first. Unweighted scores. */
  players: Omit<TrendingPlayer, 'rank'>[];
}

const ET = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

/** The last `DAYS` US-Eastern days, oldest first, as YYYY-MM-DD. */
export function windowDays(now = new Date()): string[] {
  const out: string[] = [];
  for (let i = DAYS - 1; i >= 0; i--) out.push(ET.format(new Date(now.getTime() - i * 86_400_000)));
  return [...new Set(out)];
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** ESPN athlete ids tagged on the league's news stories published since `since`, with story counts. */
async function newsMentions(l: League, since: number): Promise<Map<string, number>> {
  const raw = await cached(`${SITE}/${seg(l.sport)}/${seg(l.key)}/news?limit=50`, 30 * MINUTE).catch(() => null);
  const counts = new Map<string, number>();
  for (const a of raw?.articles ?? []) {
    if (Date.parse(a.published ?? '') < since) continue;
    const ids = new Set<string>();
    for (const c of a.categories ?? []) {
      const id = c.type === 'athlete' ? (c.athleteId ?? c.athlete?.id) : undefined;
      if (id) ids.add(String(id));
    }
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** Score a league's finished games of the window (pure: no network), for tests and buildLeague. */
export function scoreWeek(l: Pick<League, 'key' | 'sport'>, games: BoxScore[], news: Map<string, number>): LeagueWeek['players'] {
  const weeks = new Map<string, Week>();
  for (const g of games) {
    for (const side of g.teams) {
      const lines = new Map<string, { athlete: { id: string; name: string; shortName?: string; headshot?: string; position?: string; jersey?: string }; line: Line; played: boolean }>();
      for (const cat of side.categories) {
        for (const a of cat.athletes) {
          if (!a.id || a.id === 'undefined') continue;
          const row = lines.get(a.id) ?? { athlete: a, line: new Map(), played: false };
          if (!a.didNotPlay && a.stats.some((v) => v !== '' && v !== '--')) row.played = true;
          cat.labels.forEach((label, i) => {
            if (a.stats[i] !== undefined && a.stats[i] !== '' && a.stats[i] !== '--') row.line.set(`${cat.name ?? ''}|${label}`, a.stats[i]);
          });
          lines.set(a.id, row);
        }
      }
      for (const [id, { athlete, line, played }] of lines) {
        if (!played) continue;
        if (l.sport === 'basketball' && n(get(line, '', 'MIN')) <= 0 && !n(get(line, '', 'PTS'))) continue;
        const week =
          weeks.get(id) ??
          ({ player: toPlayer(l, athlete, side.team), games: 0, production: 0, totals: new Map(), last: '', wins: 0, losses: 0 } as Week);
        week.games++;
        week.production += impact(l.sport, line, side.winner);
        addTotals(week, line);
        if (side.winner === true) week.wins++;
        else if (side.winner === false && g.teams.some((x) => x.winner)) week.losses++;
        if (g.date >= week.last) {
          week.last = g.date;
          week.player = toPlayer(l, athlete, side.team);
        }
        weeks.set(id, week);
      }
    }
  }
  const list = [...weeks.values()].filter((w) => w.production > 0);
  const best = Math.max(0, ...list.map((w) => w.production));
  if (!best) return [];
  return list
    .map((w) => {
      const stories = news.get(w.player.id) ?? 0;
      const score = PRODUCTION * ((100 * w.production) / best) + BUZZ * Math.min(100, (100 * stories) / FULL_BUZZ_STORIES);
      return { player: w.player, score: Math.round(score * 10) / 10, games: w.games, stats: keyStats(l.sport, w), news: stories };
    })
    .sort((a, b) => b.score - a.score || a.player.name.localeCompare(b.player.name));
}

function toPlayer(l: Pick<League, 'key' | 'sport'>, a: { id: string; name: string; shortName?: string; headshot?: string; position?: string; jersey?: string }, team: TeamRef): PlayerSummary {
  return {
    id: a.id,
    sport: l.sport,
    league: l.key,
    name: a.name,
    shortName: a.shortName,
    // Box scores often leave out headshots; ESPN serves them by id for the pro leagues.
    headshot: a.headshot ?? (l.key.includes('college') || l.sport === 'soccer' ? undefined : `https://a.espncdn.com/i/headshots/${l.key}/players/full/${a.id}.png`),
    position: a.position,
    jersey: a.jersey,
    team,
  };
}

async function buildLeague(l: League, now = new Date()): Promise<LeagueWeek> {
  const days = windowDays(now);
  const today = days[days.length - 1];
  const boards = await mapLimit(days, 4, (d) =>
    cached(`${SITE}/${seg(l.sport)}/${seg(l.key)}/scoreboard?dates=${d.replace(/-/g, '')}`, d === today ? 5 * MINUTE : 60 * MINUTE).catch(() => null),
  );
  const finished = boards
    .flatMap((b) => b?.events ?? [])
    .filter((ev: Json) => (ev.status?.type?.state ?? ev.competitions?.[0]?.status?.type?.state) === 'post' && ev.id);
  const ids = [...new Set<string>(finished.map((ev: Json) => String(ev.id)))];
  const games = await mapLimit(ids, 6, async (id) => {
    const url = `${SITE}/${seg(l.sport)}/${seg(l.key)}/summary?event=${seg(id)}`;
    const summary = await summaries.get(url, 24 * 60 * MINUTE, () => getJson(url)).catch(() => null);
    return summary ? toBoxScore(summary, l.sport, l.key, id) : null;
  });
  const since = Date.parse(`${days[0]}T05:00:00Z`);
  const news = await newsMentions(l, since);
  return {
    league: l.key,
    from: days[0],
    to: today,
    updated: new Date().toISOString(),
    players: scoreWeek(l, games.filter((g): g is BoxScore => !!g && g.state === 'post'), news),
  };
}

// ---------------------------------------------------------------- cache (stale-while-revalidate)

const built = new Map<string, { value: LeagueWeek; at: number }>();
const building = new Map<string, Promise<LeagueWeek>>();

function leagueWeek(l: League): Promise<LeagueWeek> {
  const hit = built.get(l.key);
  if (hit && Date.now() - hit.at < FRESH_MS) return Promise.resolve(hit.value);
  let p = building.get(l.key);
  if (!p) {
    p = buildLeague(l)
      .then((value) => {
        built.set(l.key, { value, at: Date.now() });
        return value;
      })
      .finally(() => building.delete(l.key));
    building.set(l.key, p);
  }
  if (hit) {
    p.catch((err) => console.error(`Trending rebuild failed for ${l.key}:`, (err as Error).message));
    return Promise.resolve(hit.value);
  }
  return p;
}

/** The week's top 25: one league (`league` key) or all of them. */
export async function getTrending(league?: string): Promise<TrendingBoard> {
  const one = league ? findLeague(league) : undefined;
  const leagues = one ? [one] : LEAGUES;
  const weeks = await mapLimit(leagues, 3, (l) =>
    leagueWeek(l).catch((err) => {
      if (one) throw err;
      console.error(`Trending failed for ${l.key}:`, (err as Error).message);
      return undefined;
    }),
  );
  const ok = weeks.filter((w): w is LeagueWeek => !!w);
  const weight = (key: string) => (one ? 1 : (LEAGUE_WEIGHT[key] ?? 0.85));
  const players = ok
    .flatMap((w) => w.players.slice(0, TOP).map((p) => ({ ...p, score: Math.round(p.score * weight(w.league) * 10) / 10 })))
    .sort((a, b) => b.score - a.score || a.player.name.localeCompare(b.player.name))
    .slice(0, TOP)
    .map((p, i) => ({ rank: i + 1, ...p }));
  const days = windowDays();
  return {
    league: one?.key,
    from: ok[0]?.from ?? days[0],
    to: ok[0]?.to ?? days[days.length - 1],
    updated: ok.map((w) => w.updated).sort()[0] ?? new Date().toISOString(),
    players,
  };
}

/** Build every league's board now and keep them fresh, so requests never wait on ESPN. */
export function warmTrending(everyMs = FRESH_MS): () => void {
  const run = () => void getTrending().catch((err) => console.error('Trending warm-up failed:', (err as Error).message));
  const first = setTimeout(run, 5_000);
  const timer = setInterval(run, everyMs + 1_000);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
