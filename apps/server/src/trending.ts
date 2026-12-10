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
import { whenQuiet } from './activity';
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
  type TeamTrending,
  type TrendingPlayer,
  type TrendingStat,
  addTotals,
  get,
  impact,
  keyStats,
  n,
  type Line,
  type Week,
} from '@player-radar/shared';
import { TtlCache } from './cache';

// Moved to @player-radar/shared (the game page ranks squads with them); re-exported for the tests.
export { impact, keyStats };
import { SITE, cached, getJson, toBoxScore } from './espn';
import { aaFinishedBoxes, isAA } from './milb';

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
  'college-baseball': 0.75,
  'double-a': 0.75,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const seg = encodeURIComponent;

/** Finished games' summaries (they don't change). Kept apart from the shared 500-entry cache. */
const summaries = new TtlCache(3000);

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
  // Double-A: MLB's stats API instead of ESPN (no news there, so production only).
  if (isAA(l.key)) {
    const games = await aaFinishedBoxes(days[0], today, whenQuiet);
    return { league: l.key, from: days[0], to: today, updated: new Date().toISOString(), players: scoreWeek(l, games, new Map()) };
  }
  const boards = await mapLimit(days, 4, (d) =>
    cached(`${SITE}/${seg(l.sport)}/${seg(l.key)}/scoreboard?dates=${d.replace(/-/g, '')}`, d === today ? 5 * MINUTE : 60 * MINUTE).catch(() => null),
  );
  const finished = boards
    .flatMap((b) => b?.events ?? [])
    .filter((ev: Json) => (ev.status?.type?.state ?? ev.competitions?.[0]?.status?.type?.state) === 'post' && ev.id);
  const ids = [...new Set<string>(finished.map((ev: Json) => String(ev.id)))];
  // A few hundred box-score downloads slow the connection the app's requests come in on: two at a time, and only
  // while nobody is loading a page (see activity.ts).
  const games = await mapLimit(ids, 2, async (id) => {
    const url = `${SITE}/${seg(l.sport)}/${seg(l.key)}/summary?event=${seg(id)}`;
    if (!summaries.has(url)) await whenQuiet();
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
  const weeks = await mapLimit(leagues, 1, (l) =>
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

/** Every player on the given teams who played this week, ranked within their team by trend score. */
export async function getTeamTrending(league: string, teamIds: string[]): Promise<TeamTrending[]> {
  const l = findLeague(league);
  if (!l) return [];
  const week = await leagueWeek(l);
  return teamIds.map((id) => ({
    teamId: id,
    players: week.players.filter((p) => p.player.team?.id === id).map((p, i) => ({ rank: i + 1, ...p })),
  }));
}

/** Build every league's board now and keep them fresh, so requests never wait on ESPN. */
export function warmTrending(everyMs = FRESH_MS): () => void {
  const run = () => void getTrending().catch((err) => console.error('Trending warm-up failed:', (err as Error).message));
  // Give the first app requests after a restart a head start: this build parses hundreds of box scores.
  const first = setTimeout(run, 20_000);
  const timer = setInterval(run, everyMs + 1_000);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}

/**
 * A player's place on their league's Trending list this week, only if that list is already built
 * (never starts the ESPN fan-out, so callers like the player insight stay fast).
 */
export function trendingRankIfBuilt(league: string, playerId: string): { rank: number; score: number } | undefined {
  const players = built.get(league)?.value.players;
  const i = players?.findIndex((p) => p.player.id === playerId) ?? -1;
  return players && i >= 0 && i < 25 ? { rank: i + 1, score: players[i].score } : undefined;
}
