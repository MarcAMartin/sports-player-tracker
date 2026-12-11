/**
 * Thin client for ESPN's public (unauthenticated) JSON endpoints, plus normalizers that turn
 * their responses into the shapes defined in @player-radar/shared.
 *
 * These endpoints are undocumented, so every field access is defensive.
 */
import type {
  BoxScore,
  BoxScoreAthlete,
  BoxScoreCategory,
  BoxScoreTeam,
  FootballSituation,
  ScoringPlay,
  ScoringDrive,
  CourtShot,
  GamePlay,
  GameOdds,
  InjuryReport,
  GameInfo,
  GameLog,
  GameLogEntry,
  PlayerDetail,
  PlayerSummary,
  Roster,
  StatHighlight,
  StatTable,
  TeamRef,
  TodayGame,
  TodayStatLine,
  UpcomingGame,
  GameLines,
  ScoreboardGame,
  InjuryItem,
  GamePreview,
  Leaderboard,
  LeaderRow,
  TeamSchedule,
  TeamScheduleGame,
  CareerCategory,
  CareerStats,
} from '@player-radar/shared';
import { HttpError } from './errors';
import { TtlCache } from './cache';
import { aaBoxScore, aaCareer, aaGameDays, aaGameLog, aaGamesInWindow, aaPlayer, aaRoster, aaScoreboard, aaTeamSchedule, aaTeams, aaUpcoming, isAA, searchAA } from './milb';
import { cbbConferenceIds, cbbGameLog, cbbRoster, enrichCbbPlayer, isCbb, rememberCbbTeams, searchCbb } from './college-baseball';

export const SITE = 'https://site.api.espn.com/apis/site/v2/sports';
export const COMMON = 'https://site.web.api.espn.com/apis/common/v3';

const MINUTE = 60_000;
const cache = new TtlCache(4000);

/** How long an expired player profile, game log or team schedule may still be served while a fresh copy loads. */
const STALE_OK = 12 * 60 * MINUTE;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

export class UpstreamError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function getJson(url: string, timeoutMs = 10_000): Promise<Json> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'StatLine/0.1' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    console.error(`ESPN unreachable: ${url}`, (err as Error).cause ?? err);
    throw new UpstreamError("Couldn't load the latest sports data. Try again in a moment.", 502);
  }
  if (!res.ok) {
    throw new UpstreamError(res.status === 404 ? 'Not found' : `Sports data request failed (${res.status})`, res.status === 404 ? 404 : 502);
  }
  // The timeout also covers reading the body: a slow or cut-off body is ESPN's fault, not a 500.
  try {
    return await res.json();
  } catch (err) {
    console.error(`ESPN body failed: ${url}`, (err as Error).name);
    throw new UpstreamError("Couldn't load the latest sports data. Try again in a moment.", 502);
  }
}

export function cached(url: string, ttlMs: number, timeoutMs?: number): Promise<Json> {
  return cache.get(url, ttlMs, () => getJson(url, timeoutMs));
}

/** Like cached(), but a copy that expired less than maxStaleMs ago is served at once and refreshed in the background. */
export function cachedStale(url: string, ttlMs: number, maxStaleMs: number): Promise<Json> {
  return cache.getStale(url, ttlMs, maxStaleMs, () => getJson(url));
}

const seg = encodeURIComponent;

// ---------------------------------------------------------------- normalizers

export function toTeam(t: Json): TeamRef | undefined {
  if (!t || !t.id) return undefined;
  return {
    id: String(t.id),
    name: t.displayName ?? t.name ?? '',
    abbreviation: t.abbreviation ?? undefined,
    logo: t.logos?.[0]?.href ?? t.logo ?? undefined,
    color: t.color ?? undefined,
    altColor: t.alternateColor ?? undefined,
  };
}

export function toSearchResult(item: Json): PlayerSummary {
  return {
    id: String(item.id),
    sport: item.sport,
    league: String(item.league ?? item.defaultLeagueSlug ?? '').toLowerCase(),
    name: item.displayName,
    shortName: item.shortName,
    headshot: item.headshot?.href,
    position: item.position?.abbreviation,
    jersey: item.jersey,
    active: item.isActive ?? undefined,
    team: toTeam(item.teamRelationships?.find((r: Json) => r.type === 'team')?.core),
  };
}

export function toGame(ev: Json): GameInfo | undefined {
  if (!ev?.id) return undefined;
  return {
    id: String(ev.id),
    date: ev.date,
    name: ev.name,
    shortName: ev.shortName,
    state: typeof ev.status === 'string' ? ev.status : ev.status?.type?.state,
    statusText: ev.fullStatus?.type?.shortDetail ?? ev.fullStatus?.type?.description,
    competitors: (ev.competitors ?? []).map((c: Json) => ({
      abbreviation: c.abbreviation ?? c.team?.abbreviation,
      name: c.displayName ?? c.team?.displayName,
      logo: c.logo ?? c.team?.logo,
      score: c.score?.displayValue ?? c.score,
      winner: c.winner,
      homeAway: c.homeAway,
    })),
    url: ev.links?.[0]?.href,
  };
}

export function toStatTable(stats: Json): StatTable | undefined {
  if (!stats?.labels || !Array.isArray(stats.splits)) return undefined;
  return {
    labels: stats.labels,
    names: stats.names ?? stats.labels,
    displayNames: stats.displayNames ?? stats.labels,
    rows: stats.splits.map((s: Json) => ({ name: s.displayName, values: (s.stats ?? []).map(String) })),
  };
}

const OUT = ['out', 'injured reserve', 'ir', 'doubtful', 'suspension', 'suspended', 'physically unable to perform', 'pup', 'non-football injury', 'reserve'];

/** The latest injury entry, mapped to red (out) / yellow (questionable). Undefined when healthy. */
export function toInjury(athlete: Json): InjuryReport | undefined {
  const list: Json[] = athlete?.injuries ?? [];
  const inj = [...list].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
  const status: string | undefined = inj?.status ?? inj?.type?.description;
  if (!inj || !status || /^active$/i.test(status)) return undefined;
  const key = status.toLowerCase();
  return {
    status,
    severity: OUT.some((w) => key.startsWith(w)) ? 'out' : 'questionable',
    type: inj.details?.type,
    side: inj.details?.side && inj.details.side !== 'Not Specified' ? inj.details.side : undefined,
    note: inj.shortComment,
    returnDate: inj.details?.returnDate,
    date: inj.date,
  };
}

export function toPlayerDetail(sport: string, league: string, athlete: Json, overview: Json): PlayerDetail {
  const highlights: StatHighlight[] = (athlete.statsSummary?.statistics ?? []).map((s: Json) => ({
    label: s.abbreviation ?? s.shortDisplayName,
    name: s.name,
    displayName: s.displayName,
    value: s.displayValue,
    rank: s.rankDisplayValue,
  }));
  const ev = overview?.nextGame?.league?.events?.[0];
  return {
    id: String(athlete.id),
    sport,
    league,
    name: athlete.displayName ?? athlete.fullName,
    shortName: athlete.shortName,
    headshot: athlete.headshot?.href,
    position: athlete.position?.abbreviation,
    jersey: athlete.displayJersey?.replace('#', '') ?? athlete.jersey,
    team: toTeam(athlete.team),
    active: athlete.active,
    age: athlete.age,
    height: athlete.displayHeight,
    weight: athlete.displayWeight,
    birthPlace: athlete.displayBirthPlace,
    birthDate: athlete.displayDOB,
    experience: athlete.displayExperience,
    draft: athlete.displayDraft,
    // College players' school is already their team.
    college: league.includes('college') ? undefined : (athlete.college?.name ?? athlete.college?.shortName ?? undefined),
    debutYear: Number(athlete.debutYear) || undefined,
    draftYear: Number(String(athlete.displayDraft ?? '').match(/^(\d{4})/)?.[1]) || undefined,
    status: athlete.status?.name,
    injury: toInjury(athlete),
    highlightsTitle: athlete.statsSummary?.displayName,
    highlights,
    stats: toStatTable(overview?.statistics),
    game: toGame(ev),
    gameLabel: overview?.nextGame?.displayName,
    espnUrl: athlete.links?.find((l: Json) => l.rel?.includes('playercard'))?.href ?? athlete.links?.[0]?.href,
  };
}

export function toGameLog(raw: Json): GameLog {
  const events = raw?.events ?? {};
  const seasonType = (raw?.seasonTypes ?? []).find((st: Json) =>
    (st.categories ?? []).some((c: Json) => c.type === 'event' && c.events?.length),
  );
  const games: GameLogEntry[] = [];
  for (const cat of seasonType?.categories ?? []) {
    if (cat.type !== 'event') continue;
    for (const e of cat.events ?? []) {
      const meta = events[e.eventId] ?? {};
      games.push({
        eventId: String(e.eventId),
        date: meta.gameDate,
        atVs: meta.atVs,
        result: meta.gameResult,
        score: meta.score,
        opponent: meta.opponent
          ? {
              id: String(meta.opponent.id ?? ''),
              name: meta.opponent.displayName,
              abbreviation: meta.opponent.abbreviation,
              logo: meta.opponent.logo,
            }
          : undefined,
        values: (e.stats ?? []).map(String),
      });
    }
  }
  games.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return {
    season: seasonType?.displayName,
    labels: raw?.labels ?? [],
    names: raw?.names ?? [],
    displayNames: raw?.displayNames ?? [],
    games,
  };
}

const GROUP_NAMES: Record<string, string> = {
  specialTeam: 'Special Teams',
  injuredReserveOrOut: 'Injured Reserve / Out',
  practiceSquad: 'Practice Squad',
};

function prettyGroup(raw: string): string {
  const key = raw.charAt(0).toLowerCase() + raw.slice(1);
  if (GROUP_NAMES[key]) return GROUP_NAMES[key];
  return raw.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, (c) => c.toUpperCase());
}

export function toRoster(raw: Json): Roster {
  const athletes: Json[] = raw?.athletes ?? [];
  const toPlayer = (a: Json): PlayerSummary => ({
    id: String(a.id),
    sport: '',
    league: '',
    name: a.displayName ?? a.fullName,
    headshot: a.headshot?.href,
    position: a.position?.abbreviation,
    jersey: a.jersey,
  });
  const grouped = athletes.length > 0 && Array.isArray(athletes[0]?.items);
  const groups = grouped
    ? athletes.map((g) => ({
        name: prettyGroup(String(g.position ?? 'Players')),
        players: (g.items ?? []).map(toPlayer),
      })).filter((g) => g.players.length > 0)
    : [{ name: 'Players', players: athletes.map(toPlayer) }];
  return { team: toTeam(raw?.team) ?? { id: '', name: '' }, groups };
}

// ---------------------------------------------------------------- fetchers

export async function searchPlayers(q: string, league?: string): Promise<PlayerSummary[]> {
  if (league && isAA(league.toLowerCase())) return searchAA(q);
  const url = `${COMMON}/search?query=${seg(q)}&limit=25&type=player`;
  const data = await cached(url, 10 * MINUTE);
  let items: PlayerSummary[] = (data?.items ?? []).filter((i: Json) => i.type === 'player').map(toSearchResult);
  if (league) items = items.filter((i) => i.league === league.toLowerCase());
  // ESPN has no Double-A or college baseball players: search those in their own indexes.
  if (!league || isAA(league.toLowerCase())) {
    const extra = await searchAA(q, 25).catch(() => []);
    items = league ? [...items, ...extra] : [...items, ...extra.slice(0, 10)];
  }
  if (!league || isCbb(league.toLowerCase())) {
    const seen = new Set(items.map((i) => `${i.league}:${i.id}`));
    const extra = (await searchCbb(q, 25).catch(() => [])).filter((p) => !seen.has(`${p.league}:${p.id}`));
    items = league ? [...items, ...extra] : [...items, ...extra.slice(0, 10)];
  }
  return items;
}

/** A college baseball athlete from ESPN's core API, shaped like the common API's record (no team: the box-score index adds it). */
async function coreAthlete(league: string, id: string): Promise<Json | undefined> {
  const a = await cached(`https://sports.core.api.espn.com/v2/sports/baseball/leagues/${seg(league)}/athletes/${seg(id)}`, 60 * MINUTE).catch(() => null);
  if (!a?.id) return undefined;
  const bp = a.birthPlace ?? {};
  return {
    ...a,
    team: undefined,
    position: undefined,
    displayBirthPlace: [bp.city, bp.state ?? bp.country].filter(Boolean).join(', ') || undefined,
    links: (a.links ?? []).filter((l: Json) => l.href),
  };
}

export async function getPlayer(sport: string, league: string, id: string): Promise<PlayerDetail> {
  if (isAA(league)) return aaPlayer(id);
  const base = `${COMMON}/sports/${seg(sport)}/${seg(league)}/athletes/${seg(id)}`;
  const [athleteRes, overview] = await Promise.all([
    // ESPN's athlete record errors for some college baseball players: fall back to its core API's below.
    isCbb(league) ? cachedStale(base, 10 * MINUTE, STALE_OK).catch(() => null) : cachedStale(base, 10 * MINUTE, STALE_OK),
    cachedStale(`${base}/overview`, 5 * MINUTE, STALE_OK).catch(() => null),
  ]);
  const athlete = athleteRes?.athlete ?? (isCbb(league) ? await coreAthlete(league, id) : undefined);
  if (!athlete) throw new UpstreamError('Player not found', 404);
  const detail = toPlayerDetail(sport, league, athlete, overview);
  return isCbb(league) ? enrichCbbPlayer(detail) : detail;
}

/** ESPN's season-by-season stats → one table per category: seasons newest first, then the career line. */
export function toCareer(data: Json): CareerStats {
  const teams: Record<string, string> = {};
  for (const [slug, t] of Object.entries((data?.teams ?? {}) as Record<string, Json>)) teams[slug] = t?.abbreviation ?? '';
  const categories: CareerCategory[] = [];
  for (const c of (data?.categories ?? []) as Json[]) {
    const seasons: Json[] = c?.statistics ?? [];
    const labels: string[] = c?.labels ?? [];
    if (!seasons.length || !labels.length) continue;
    const rows = [...seasons]
      .sort((a, b) => Number(b.season?.year ?? 0) - Number(a.season?.year ?? 0))
      .map((s) => ({
        name: String(s.season?.displayName ?? s.season?.year ?? ''),
        values: [teams[s.teamSlug] || '—', ...((s.stats ?? []) as unknown[]).map(String)],
      }));
    if (Array.isArray(c.totals) && c.totals.length) rows.push({ name: 'Career', values: ['', ...c.totals.map(String)] });
    categories.push({
      name: String(c.name ?? categories.length),
      // "Regular Season Averages" → "Averages", "Career Batting" → "Batting" (NHL's is just "Regular Season").
      title: String(c.displayName ?? c.name ?? 'Stats').trim().replace(/^(Regular Season|Career)\s*/i, '') || 'Regular Season',
      table: { labels: ['Team', ...labels], names: ['team', ...(c.names ?? labels)], displayNames: ['Team', ...(c.displayNames ?? labels)], rows },
    });
  }
  return { categories };
}

export async function getCareer(sport: string, league: string, id: string): Promise<CareerStats> {
  if (isAA(league)) return aaCareer(id);
  // ESPN has no season-by-season stats for college baseball (its endpoint errors).
  if (isCbb(league)) return { categories: [] };
  const url = `${COMMON}/sports/${seg(sport)}/${seg(league)}/athletes/${seg(id)}/stats`;
  const data = await cached(url, 30 * MINUTE).catch((err) => {
    if (err instanceof UpstreamError && err.status === 404) return null;
    throw err;
  });
  return toCareer(data);
}

/** Flags the stat tiles that open a league leaderboard (`getLeaders`). */
export async function withLeaders(detail: PlayerDetail, waitMs = 800): Promise<PlayerDetail> {
  // Each tile's check can take several ESPN calls the first time: don't hold the page for them. Past `waitMs`
  // a tile goes out without its leaderboard link, and the check carries on so the link is there next visit.
  const highlights = await Promise.all(
    detail.highlights.map(async (h) => {
      if (!h.rank) return h;
      const check = hasBoard(detail.sport, detail.league, h.name, detail.id, h).catch(() => false);
      const ok = await Promise.race([check, new Promise<false>((r) => setTimeout(() => r(false), waitMs))]);
      return ok ? { ...h, leaders: true } : h;
    }),
  );
  return { ...detail, highlights };
}

/**
 * The `statistics/byathlete` categories that rank this stat. ESPN lists far more stats than it sorts
 * by: an unsupported sort fails or quietly returns the default order (NFL forced fumbles), so each
 * one is tried once on a short list and kept only if the list comes back in order.
 */
async function leaderCategories(sport: string, league: string, stat: string): Promise<string[]> {
  const index = await cached(leadersIndexUrl(sport, league), 60 * MINUTE);
  const names: string[] = (index?.categories ?? []).filter((c: Json) => c.names?.includes(stat)).map((c: Json) => String(c.name));
  const ok = await Promise.all(
    names.map((cat) =>
      cached(leadersUrl(sport, league, cat, stat, 50), 6 * 60 * MINUTE)
        .then((raw) => sortHonored(raw, cat, stat))
        .catch(() => false),
    ),
  );
  return names.filter((_, i) => ok[i]);
}

/** The list came back sorted by this stat, best value first (ESPN sorts every stat high to low). */
function sortHonored(raw: Json, category: string, stat: string): boolean {
  const cat = (raw?.categories ?? []).find((c: Json) => c.name === category);
  const idx: number = cat?.names?.indexOf(stat) ?? -1;
  if (idx < 0) return false;
  const xs: number[] = (raw?.athletes ?? [])
    .map((a: Json) => (a.categories ?? []).find((x: Json) => x.name === category)?.values?.[idx])
    .filter((v: unknown) => typeof v === 'number');
  if (xs.length < 2 || !(xs[0] > xs[xs.length - 1])) return false;
  return xs.every((x, i) => i === 0 || x <= xs[i - 1]);
}

function leadersIndexUrl(sport: string, league: string): string {
  return `${COMMON}/sports/${seg(sport)}/${seg(league)}/statistics/byathlete?limit=1`;
}

// ---------------------------------------------------------------- leaderboards

const LEADERS_TOP = 25;

function ordinal(n: number): string {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

/** "9th", or "Tied-7th" when someone else shares the rank: ESPN's wording on the player card. */
export function rankLabel(rank: number, tied: boolean): string {
  return `${tied ? 'Tied-' : ''}${ordinal(rank)}`;
}

/**
 * Turns one ESPN `statistics/byathlete` page into ranked rows for one stat.
 *
 * The rank on a player card's stat tile is the same number ESPN puts in this list's `ranks`, so rows
 * are ordered by it: that keeps "lower is better" stats (ERA, NFL interceptions thrown) the right way
 * round. Where ESPN leaves ranks out ("-"), the list's own order (best first) and equal values decide.
 */
export function toLeaderRows(
  raw: Json,
  sport: string,
  league: string,
  category: string,
  stat: string,
  expect?: { id: string; rank: number },
): LeaderRow[] {
  const cat = (raw?.categories ?? []).find((c: Json) => c.name === category);
  const idx: number = cat?.names?.indexOf(stat) ?? -1;
  if (idx < 0) return [];
  type Ranked = { order: number; value: string; raw: unknown; espnRank?: number; player: LeaderRow['player'] };
  let rows: Ranked[] = (raw?.athletes ?? []).flatMap((a: Json, order: number): Ranked[] => {
    const c = (a.categories ?? []).find((x: Json) => x.name === category);
    const value = c?.totals?.[idx];
    if (value == null || value === '-' || value === '') return [];
    const espnRank = Number(c?.ranks?.[idx]);
    const at = a.athlete ?? {};
    const player: LeaderRow['player'] = {
      id: String(at.id),
      sport,
      league,
      name: at.displayName,
      shortName: at.shortName,
      headshot: at.headshot?.href,
      position: at.position?.abbreviation,
      jersey: at.jersey,
      team: at.teamId
        ? { id: String(at.teamId), name: at.teamName ?? at.teamShortName ?? '', abbreviation: at.teamShortName, logo: at.teamLogos?.[0]?.href }
        : undefined,
    };
    return [{ order, value: String(value), raw: c?.values?.[idx] ?? value, espnRank: Number.isFinite(espnRank) && espnRank > 0 ? espnRank : undefined, player }];
  });
  // Players ESPN doesn't rank ("-") haven't qualified (too few games / attempts): leave them out.
  // A few stats (NBA FG%) carry junk ranks instead: those use the list's order. The player's own row
  // tells them apart (its rank is the one on their tile); without it, ranks must roughly count 1, 2, 2, 4….
  const byRank = rows.filter((r) => r.espnRank != null).sort((a, b) => a.espnRank! - b.espnRank! || a.order - b.order);
  const mine = expect ? rows.find((r) => r.player.id === expect.id) : undefined;
  const ranked = mine
    ? mine.espnRank === expect!.rank
    : byRank.length > 0 && byRank.every((r, i) => (i > 0 && r.espnRank === byRank[i - 1].espnRank) || Math.abs(r.espnRank! - (i + 1)) <= 3);
  if (ranked) rows = byRank;
  const out: LeaderRow[] = [];
  rows.forEach((r, i) => {
    const prev = i > 0 ? rows[i - 1] : undefined;
    const rank = ranked ? r.espnRank! : prev && prev.raw === r.raw ? out[i - 1].rank : i + 1;
    out.push({ rank, rankLabel: '', value: r.value, player: r.player });
  });
  const count = new Map<number, number>();
  for (const r of out) count.set(r.rank, (count.get(r.rank) ?? 0) + 1);
  for (const r of out) r.rankLabel = rankLabel(r.rank, (count.get(r.rank) ?? 0) > 1);
  return out;
}

function leadersUrl(sport: string, league: string, category: string, stat: string, limit: number, dir: 'asc' | 'desc' = 'desc', page = 1): string {
  return `${COMMON}/sports/${seg(sport)}/${seg(league)}/statistics/byathlete?limit=${limit}${page > 1 ? `&page=${page}` : ''}&sort=${seg(`${category}.${stat}:${dir}`)}`;
}

/** How many rows a leaderboard page reads: the top 25 with room for ties and unranked players mixed in. */
const LEADERS_PAGE = 100;

/** ESPN's ranks for one stat, in list order (unranked rows left out). */
function listRanks(raw: Json, category: string, stat: string): number[] {
  const cat = (raw?.categories ?? []).find((c: Json) => c.name === category);
  const idx: number = cat?.names?.indexOf(stat) ?? -1;
  return (raw?.athletes ?? [])
    .map((a: Json) => Number((a.categories ?? []).find((x: Json) => x.name === category)?.ranks?.[idx]))
    .filter((n: number) => Number.isFinite(n) && n > 0);
}

/** The page starts at the top of a real ranking: it holds the #1 and counts on from there. */
function startsRanking(raw: Json, category: string, stat: string): boolean {
  const ranks = listRanks(raw, category, stat);
  return ranks.includes(1) && new Set(ranks).size >= Math.min(3, ranks.length);
}

type Board = { cat: Json; rows: LeaderRow[]; raw: Json; dir: 'asc' | 'desc'; full: boolean };

/**
 * Whether a tile opens a board, cheaply (the player page waits on it): the stat's short sort checks are
 * cached for hours. Only a stat ESPN sorts in some of its categories but not others needs the lists.
 */
async function hasBoard(sport: string, league: string, stat: string, playerId: string, tile: StatHighlight): Promise<boolean> {
  const index = await cached(leadersIndexUrl(sport, league), 60 * MINUTE);
  const all = (index?.categories ?? []).filter((c: Json) => c.names?.includes(stat)).length;
  const sortable = (await leaderCategories(sport, league, stat)).length;
  if (!sortable) return false;
  if (sortable === all) return true;
  return (await resolveBoard(sport, league, stat, playerId, tile)) != null;
}

async function resolveBoard(sport: string, league: string, stat: string, playerId?: string, tile?: StatHighlight): Promise<Board | undefined> {
  const index = await cached(leadersIndexUrl(sport, league), 60 * MINUTE);
  const all: Json[] = (index?.categories ?? []).filter((c: Json) => c.names?.includes(stat));
  const sortable = await leaderCategories(sport, league, stat);
  const categories = all.filter((c) => sortable.includes(c.name));
  if (!categories.length) return undefined;
  const tileRank = Number(/\d+/.exec(tile?.rank ?? '')?.[0]);
  const expect = playerId && tileRank > 0 ? { id: playerId, rank: tileRank } : undefined;
  // Full lists run to 4 MB and come close to ESPN's timeout, so a board reads one page, sorted the way
  // ESPN ranks the stat: high to low, or low to high (ERA, NFL interceptions thrown). Only when neither
  // page starts with the #1 (NHL goalie stats sit under hundreds of skaters, NBA FG% has junk ranks)
  // does it read the whole list, with more time.
  const load = async (cat: Json): Promise<Board> => {
    const probe = (dir: 'asc' | 'desc') => cached(leadersUrl(sport, league, cat.name, stat, 50, dir), 6 * 60 * MINUTE);
    let dir: 'asc' | 'desc' | undefined;
    if (startsRanking(await probe('desc'), cat.name, stat)) dir = 'desc';
    else if (startsRanking(await probe('asc'), cat.name, stat)) dir = 'asc';
    const raw = dir
      ? await cached(leadersUrl(sport, league, cat.name, stat, LEADERS_PAGE, dir), 15 * MINUTE)
      : await cached(leadersUrl(sport, league, cat.name, stat, 1000), 15 * MINUTE, 30_000);
    return { cat, raw, dir: dir ?? 'desc', full: !dir, rows: toLeaderRows(raw, sport, league, cat.name, stat, expect) };
  };
  /** This list has the player with their tile's value: on the board's page, or on the page their rank falls on. */
  const holds = async (board: Board): Promise<boolean> => {
    const mine = (rows: LeaderRow[]) => rows.some((r) => r.player.id === playerId && r.value === tile?.value);
    if (mine(board.rows) || board.full || !(tileRank > 0)) return mine(board.rows);
    // Ties put a player at or after their rank: look on that page and the next (page 1 is the board).
    const first = Math.ceil(tileRank / LEADERS_PAGE);
    for (const page of [first, first + 1].filter((n) => n > 1)) {
      const raw = await cached(leadersUrl(sport, league, board.cat.name, stat, LEADERS_PAGE, board.dir, page), 15 * MINUTE).catch(() => null);
      if (raw && mine(toLeaderRows(raw, sport, league, board.cat.name, stat))) return true;
    }
    return false;
  };
  if (all.length === 1 || !playerId || !tile) return load(categories[0]);
  for (const cat of categories) {
    const board = await load(cat);
    if (await holds(board)) return board;
  }
  // Not found in any list: only safe when every category of this stat is sortable (then it's the first).
  return categories.length === all.length ? load(categories[0]) : undefined;
}

/**
 * The league's top 25 for one of a player's stat tiles, plus the player at the bottom when they rank
 * lower. Only tiles ESPN ranks (a "9th" under the value) have a leaderboard.
 */
export async function getLeaders(sport: string, league: string, stat: string, playerId?: string): Promise<Leaderboard> {
  if (isAA(league)) throw new UpstreamError('No leaderboard for this stat', 404);
  const player = playerId ? await getPlayer(sport, league, playerId).catch(() => undefined) : undefined;
  const tile = player?.highlights.find((h) => h.name === stat);
  const tileRank = Number(/\d+/.exec(tile?.rank ?? '')?.[0]);
  const chosen = await resolveBoard(sport, league, stat, player ? playerId : undefined, tile);
  if (!chosen) throw new UpstreamError('No leaderboard for this stat', 404);
  const { cat, rows, raw } = chosen;
  const at = cat.names.indexOf(stat);
  const top = rows.slice(0, LEADERS_TOP);
  let me: LeaderRow | undefined;
  if (playerId && !top.some((r) => r.player.id === playerId)) {
    me = rows.find((r) => r.player.id === playerId);
    // Not in ESPN's qualified list but the card still shows a rank: fall back to the card.
    if (!me && player && tile?.rank) {
      if (tileRank > LEADERS_TOP) {
        me = {
          rank: tileRank,
          rankLabel: tile.rank,
          value: tile.value,
          player: { id: player.id, sport, league, name: player.name, shortName: player.shortName, headshot: player.headshot, position: player.position, jersey: player.jersey, team: player.team },
        };
      }
    }
  }
  const season = raw?.requestedSeason;
  return {
    stat,
    label: tile?.label ?? cat.labels?.[at] ?? stat,
    displayName: tile?.displayName ?? cat.displayNames?.[at] ?? stat,
    season: season ? `${season.displayName ?? season.year ?? ''} ${season.type?.name ?? ''}`.trim() : undefined,
    total: Number(raw?.pagination?.count) || rows.length,
    rows: top,
    player: me,
  };
}

export async function getGameLog(sport: string, league: string, id: string): Promise<GameLog> {
  if (isAA(league)) return aaGameLog(id);
  if (isCbb(league)) return cbbGameLog(id);
  const url = `${COMMON}/sports/${seg(sport)}/${seg(league)}/athletes/${seg(id)}/gamelog`;
  return toGameLog(await cachedStale(url, 5 * MINUTE, STALE_OK));
}

export async function getTeams(sport: string, league: string): Promise<TeamRef[]> {
  if (isAA(league)) return aaTeams();
  const data = await cached(`${SITE}/${seg(sport)}/${seg(league)}/teams?limit=500`, 24 * 60 * MINUTE);
  const teams: Json[] = data?.sports?.[0]?.leagues?.[0]?.teams ?? [];
  return teams
    .map((t) => toTeam(t.team))
    .filter((t): t is TeamRef => !!t)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getRoster(sport: string, league: string, teamId: string): Promise<Roster> {
  if (isAA(league)) return aaRoster(teamId);
  const roster = toRoster(await cached(`${SITE}/${seg(sport)}/${seg(league)}/teams/${seg(teamId)}/roster`, 60 * MINUTE));
  // College baseball: who actually played for the team (box scores), once the index knows the team.
  if (isCbb(league)) {
    const fromBoxes = cbbRoster(roster.team);
    if (fromBoxes) return fromBoxes;
  }
  for (const g of roster.groups) for (const p of g.players) Object.assign(p, { sport, league, team: roster.team });
  return roster;
}

// ---------------------------------------------------------------- today / live games

/** A box-score category's display name ("Passing", "Batting"…), or undefined for single-table sports. */
function categoryName(cat: Json, multi: boolean): string | undefined {
  if (!multi) return undefined;
  const raw = cat.name ?? cat.type;
  if (raw) return prettyGroup(String(raw));
  const labels: string[] = cat.labels ?? [];
  if (labels.includes('IP')) return 'Pitching';
  if (labels.includes('AB')) return 'Batting';
  if (labels.includes('SV%') || labels.includes('GA')) return 'Goalies';
  return cat.text;
}

const HOUR = 60 * MINUTE;

/** Pull one athlete's lines out of a game summary's box score (all sports ESPN covers). */
export function athleteLines(summary: Json, athleteId: string): { stats: TodayStatLine[]; didNotPlay?: boolean; found: boolean } {
  const stats: TodayStatLine[] = [];
  let found = false;
  let didNotPlay: boolean | undefined;
  for (const team of summary?.boxscore?.players ?? []) {
    const cats: Json[] = team.statistics ?? [];
    for (const cat of cats) {
      const a = (cat.athletes ?? []).find((x: Json) => String(x.athlete?.id) === athleteId);
      if (!a) continue;
      found = true;
      if (a.didNotPlay) didNotPlay = true;
      if (!a.stats?.length) continue;
      stats.push({
        category: categoryName(cat, cats.length > 1),
        labels: cat.labels ?? [],
        values: a.stats.map(String),
      });
    }
  }
  // Soccer summaries list players under rosters[] instead of boxscore.players.
  if (!found) {
    for (const team of summary?.rosters ?? []) {
      const a = (team.roster ?? []).find((x: Json) => String(x.athlete?.id) === athleteId);
      if (!a) continue;
      found = true;
      const list: Json[] = (a.stats ?? []).filter((x: Json) => x.abbreviation && x.displayValue != null);
      if (list.length) stats.push({ labels: list.map((x) => x.abbreviation), values: list.map((x) => String(x.displayValue)) });
      if (a.starter === false && a.subbedIn === false) didNotPlay = true;
    }
  }
  return { stats, didNotPlay, found };
}

/** Lines from a scoreboard `competitions[0].odds[0]` or a summary `pickcenter[0]` entry. */
export function toOdds(o: Json, competitors: Json[] = []): GameOdds | undefined {
  if (!o || (o.overUnder == null && !o.details)) return undefined;
  const abbrFor = (side: Json) =>
    side?.team?.abbreviation ??
    competitors.find((c: Json) => String(c.team?.id ?? c.id) === String(side?.teamId ?? side?.team?.id))?.team?.abbreviation;
  const fav = o.awayTeamOdds?.favorite ? o.awayTeamOdds : o.homeTeamOdds?.favorite ? o.homeTeamOdds : undefined;
  const even = o.details === 'EVEN';
  const details: string | undefined = even ? 'Even' : o.details;
  const spreadNum = details && !even ? Number(details.split(' ').pop()) : NaN;
  return {
    provider: o.provider?.displayName ?? o.provider?.name,
    spreadText: details,
    spread: even ? 0 : Number.isNaN(spreadNum) ? undefined : Math.abs(spreadNum),
    favorite: even ? undefined : (details?.split(' ')[0] ?? (fav ? abbrFor(fav) : undefined)),
    overUnder: typeof o.overUnder === 'number' ? o.overUnder : undefined,
    overOdds: o.overOdds,
    underOdds: o.underOdds,
    awayMoneyline: o.awayTeamOdds?.moneyLine,
    homeMoneyline: o.homeTeamOdds?.moneyLine,
  };
}

/** ESPN scoreboard dates (US Eastern, YYYYMMDD) that overlap a time window. */
export function scoreboardDates(from: Date, to: Date): string[] {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  const days = new Set<string>();
  for (let t = from.getTime(); t <= to.getTime(); t += 3 * HOUR) days.add(fmt.format(new Date(t)).replaceAll('-', ''));
  days.add(fmt.format(to).replaceAll('-', ''));
  return [...days];
}

/**
 * A player's games in a time window (e.g. the start of today to the end of tomorrow, in the
 * viewer's time zone): live ones always, finished and upcoming ones when they start inside it.
 */
export async function getGamesInWindow(player: PlayerSummary, teamId: string | undefined, from: Date, to: Date): Promise<TodayGame[]> {
  if (teamId && isAA(player.league)) return aaGamesInWindow(player, teamId, from, to);
  if (!teamId) return [];
  const { sport, league } = player;
  const boards = await Promise.all(
    scoreboardDates(from, to).map((d) =>
      cached(`${SITE}/${seg(sport)}/${seg(league)}/scoreboard?dates=${d}`, 30_000).catch(() => null),
    ),
  );
  const seen = new Set<string>();
  const events: Json[] = [];
  for (const b of boards) {
    for (const e of b?.events ?? []) {
      if (seen.has(String(e.id))) continue;
      seen.add(String(e.id));
      const comp = e.competitions?.[0];
      if (!comp?.competitors?.some((c: Json) => String(c.team?.id ?? c.id) === teamId)) continue;
      const t = new Date(e.date).getTime();
      if (e.status?.type?.state === 'in' || (t >= from.getTime() && t < to.getTime())) events.push(e);
    }
  }
  return Promise.all(events.map((ev) => toTodayGame(player, teamId, ev)));
}

async function toTodayGame(player: PlayerSummary, teamId: string, ev: Json): Promise<TodayGame> {
  const { sport, league } = player;
  const comp = ev.competitions[0];
  const state: TodayGame['state'] = ev.status?.type?.state === 'in' ? 'in' : ev.status?.type?.state === 'post' ? 'post' : 'pre';
  let lines: ReturnType<typeof athleteLines> = { stats: [], found: false };
  let odds = toOdds(comp.odds?.[0], comp.competitors);
  let injury: TodayGame['injury'];
  const teamAbbr = (comp.competitors ?? []).find((c: Json) => String(c.team?.id ?? c.id) === teamId)?.team?.abbreviation;
  if (state === 'pre') {
    // Scoreboards omit moneylines and the inactive list; the game summary has both.
    const summary = await cached(`${SITE}/${seg(sport)}/${seg(league)}/summary?event=${seg(String(ev.id))}`, 10 * MINUTE).catch(() => null);
    if (odds && odds.awayMoneyline == null) odds = toOdds(summary?.pickcenter?.[0], summary?.header?.competitions?.[0]?.competitors) ?? odds;
    if (summary) injury = playerInjury(summary, player, teamAbbr);
  }
  if (state !== 'pre') {
    const summary = await cached(
      `${SITE}/${seg(sport)}/${seg(league)}/summary?event=${seg(String(ev.id))}`,
      state === 'in' ? 15_000 : 10 * MINUTE,
    ).catch(() => null);
    if (summary) {
      lines = athleteLines(summary, player.id);
      injury = playerInjury(summary, player, teamAbbr);
      // Once a game starts the scoreboard drops its lines; the summary keeps the closing ones.
      odds ??= toOdds(summary.pickcenter?.[0], summary.header?.competitions?.[0]?.competitors);
    }
  }
  // ESPN often leaves inactive players off the game summary's injury list (e.g. ruled out on game
  // day); their own athlete record still says Out, so fall back to that.
  if (!injury && !lines.stats.length) injury = await reportedInjury(player, ev.date);
  // Recording stats means they're playing: drop a pre-game Out / Questionable (last-minute change).
  // Getting hurt during the game (play-by-play) still shows.
  if (injury && !injury.inGame && state !== 'pre' && lines.stats.length) injury = undefined;
  return {
    id: `${league}:${player.id}:${ev.id}`,
    eventId: String(ev.id),
    player,
    state,
    date: ev.date,
    statusText: ev.status?.type?.shortDetail ?? ev.status?.type?.detail ?? '',
    competitors: (comp.competitors ?? []).map((c: Json) => ({
      id: String(c.team?.id ?? c.id),
      abbreviation: c.team?.abbreviation,
      name: c.team?.displayName,
      logo: c.team?.logo ?? c.team?.logos?.[0]?.href,
      score: state === 'pre' ? undefined : (c.score?.displayValue ?? c.score),
      winner: c.winner,
      homeAway: c.homeAway,
    })),
    teamId,
    stats: lines.stats,
    didNotPlay: lines.didNotPlay || (state !== 'pre' && lines.found && !lines.stats.length) || undefined,
    odds,
    injury,
    url: ev.links?.[0]?.href,
  };
}

/** The player's own injury report (athlete record), as a game-day status, when it's current for a game on `gameDate`. */
async function reportedInjury(player: PlayerSummary, gameDate: string): Promise<TodayGame['injury']> {
  const base = `${COMMON}/sports/${seg(player.sport)}/${seg(player.league)}/athletes/${seg(player.id)}`;
  const athlete = (await cached(base, 10 * MINUTE).catch(() => null))?.athlete;
  return injuryForGame(toInjury(athlete), gameDate);
}

/**
 * An athlete-record injury report as a game status: "Out" / "Injured Reserve" always count; a
 * questionable-type report only if it was filed in the week before the game.
 */
export function injuryForGame(rep: InjuryReport | undefined, gameDate: string): TodayGame['injury'] {
  if (!rep) return undefined;
  const age = Date.parse(gameDate) - Date.parse(rep.date ?? '');
  if (rep.severity !== 'out' && !(age > -12 * 3600_000 && age < 7 * 24 * 3600_000)) return undefined;
  const where = [rep.side, rep.type].filter(Boolean).join(' ');
  return { status: rep.status, detail: where || undefined, severity: rep.severity === 'out' ? 'out' : 'warn' };
}

export interface InjuryNote {
  playId: string;
  /** Team abbreviation as the play-by-play writes it, e.g. "DET" (WAS for Washington). */
  team: string;
  /** Abbreviated name, e.g. "P.Sewell". */
  name: string;
  returned: boolean;
  at: number;
  /** "Q2 5:12" */
  when: string;
}

const HURT = /\b([A-Z]{2,4})-([A-Z][A-Za-z.'\- ]+?) (?:was injured during the play|has returned to the game)/g;

/** Injuries (and returns) ESPN notes in a football game's play-by-play. */
export function injuryNotes(summary: Json): InjuryNote[] {
  const drives = summary?.drives;
  const plays: Json[] = [...(drives?.previous ?? []).flatMap((d: Json) => d.plays ?? []), ...(drives?.current?.plays ?? [])];
  const out: InjuryNote[] = [];
  const seen = new Set<string>();
  for (const pl of plays) {
    const text = String(pl.text ?? '');
    for (const m of text.matchAll(HURT)) {
      const returned = m[0].endsWith('returned to the game');
      const id = `${pl.id}:${m[1]}-${m[2]}:${returned ? 'back' : 'hurt'}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        playId: String(pl.id),
        team: m[1],
        name: m[2].trim(),
        returned,
        at: Date.parse(pl.wallclock ?? pl.modified ?? '') || 0,
        when: [pl.period?.number ? `Q${pl.period.number}` : '', pl.clock?.displayValue ?? ''].filter(Boolean).join(' '),
      });
    }
  }
  return out;
}

/** "P.Sewell" matches Penei Sewell (first initial + last name; ESPN sometimes uses more letters, e.g. "Bry.Thomas"). */
export function sameAthlete(abbrev: string, p: PlayerSummary): boolean {
  const [first, ...rest] = abbrev.split('.');
  const last = rest.join('.').trim().toLowerCase();
  const parts = p.name.toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\.?$/i, '').trim().split(/\s+/);
  const pLast = parts.slice(1).join(' ');
  return !!last && (pLast === last || pLast.startsWith(`${last} `) || parts.at(-1) === last) && parts[0].startsWith(first.toLowerCase());
}

/** The player's injury status for a game: hurt during it (football play-by-play) or ESPN's report. */
export function playerInjury(summary: Json, player: PlayerSummary, teamAbbr?: string): TodayGame['injury'] {
  if (summary?.header?.competitions?.[0]?.status?.type?.state !== 'pre') {
    const notes = injuryNotes(summary).filter((n) => sameAthlete(n.name, player) && (!teamAbbr || n.team === teamAbbr || n.team.startsWith(teamAbbr.slice(0, 2))));
    const last = notes.at(-1);
    if (last && !last.returned) return { status: 'Injured', detail: last.when || undefined, severity: 'warn', inGame: true };
  }
  for (const t of summary?.injuries ?? []) {
    for (const x of t.injuries ?? []) {
      if (String(x.athlete?.id) !== player.id) continue;
      const status = String(x.status ?? x.type?.description ?? '').trim();
      if (!status || /^active$/i.test(status)) return undefined;
      const d = x.details ?? {};
      const where = [d.side && !/not specified/i.test(d.side) ? d.side : '', d.type ?? ''].filter(Boolean).join(' ');
      return { status, detail: where || undefined, severity: /out|doubtful|injured reserve|suspen/i.test(status) ? 'out' : 'warn' };
    }
  }
  return undefined;
}

// ---------------------------------------------------------------- box score

function toBoxAthlete(a: Json, stats: string[]): BoxScoreAthlete {
  const p = a.athlete ?? {};
  return {
    id: String(p.id),
    name: p.displayName ?? p.fullName ?? '',
    shortName: p.shortName,
    headshot: p.headshot?.href,
    position: a.position?.abbreviation ?? p.position?.abbreviation,
    jersey: a.jersey ?? p.jersey,
    starter: a.starter,
    didNotPlay: a.didNotPlay || undefined,
    reason: a.didNotPlay ? a.reason : undefined,
    stats,
  };
}

/**
 * Soccer leagues name the knockout stage only in the season slug: "eastern-conference-playoffs---round-one" →
 * "Eastern Conference Playoffs - Round One", "mls-cup" → "MLS Cup". Regular season gives nothing.
 */
export function stageNote(slug: unknown): string | undefined {
  if (typeof slug !== 'string' || !/playoff|cup|final|knockout|round-of/i.test(slug)) return undefined;
  const word = (w: string) => (/^(mls|nwsl|usl)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1));
  return slug
    .split('---')
    .map((part) => part.split('-').filter(Boolean).map(word).join(' '))
    .join(' - ');
}

/** A poll rank worth showing: 1-25 (ESPN uses 99 for unranked). */
function pollRank(v: unknown): number | undefined {
  const n = Number(v);
  return n >= 1 && n <= 25 ? n : undefined;
}

/** Normalize an ESPN game summary into a box score (basketball, football, baseball, hockey, soccer). */
export function toBoxScore(summary: Json, sport: string, league: string, eventId: string): BoxScore {
  // Trending and the box score page both come through here: remember college baseball players' teams.
  if (isCbb(league)) rememberCbbTeams(summary);
  const comp = summary?.header?.competitions?.[0] ?? {};
  const st = comp.status?.type ?? {};
  const state: BoxScore['state'] = st.state === 'in' ? 'in' : st.state === 'post' ? 'post' : 'pre';

  const teams: BoxScoreTeam[] = (comp.competitors ?? []).map((c: Json) => ({
    team: { ...(toTeam(c.team) ?? { id: String(c.id), name: '' }), rank: pollRank(c.rank ?? c.curatedRank?.current) },
    homeAway: c.homeAway,
    score: state === 'pre' ? undefined : (c.score?.displayValue ?? c.score),
    winner: c.winner,
    record: c.record?.find((r: Json) => r.type === 'total')?.summary ?? c.record?.[0]?.summary,
    linescores: (c.linescores ?? []).map((l: Json) => String(l.displayValue ?? l.value ?? '')),
    categories: [],
  }));
  const byId = new Map(teams.map((t) => [t.team.id, t]));

  for (const tp of summary?.boxscore?.players ?? []) {
    const team = byId.get(String(tp.team?.id));
    if (!team) continue;
    const cats: Json[] = tp.statistics ?? [];
    team.categories = cats
      .map(
        (cat): BoxScoreCategory => ({
          name: categoryName(cat, cats.length > 1),
          labels: cat.labels ?? [],
          descriptions: cat.descriptions,
          athletes: (cat.athletes ?? []).map((a: Json) => toBoxAthlete(a, (a.stats ?? []).map(String))),
          totals: cat.totals?.some((v: Json) => v !== '' && v != null) ? cat.totals.map(String) : undefined,
        }),
      )
      .filter((c) => c.athletes.length > 0);
  }

  // Soccer: players and their match stats live under rosters[].
  for (const r of summary?.rosters ?? []) {
    const team = byId.get(String(r.team?.id));
    if (!team || team.categories.length) continue;
    const roster: Json[] = r.roster ?? [];
    const sample = roster.find((x) => x.stats?.length);
    if (!sample) continue;
    const keep = ['G', 'A', 'SH', 'ST', 'SV', 'GA', 'FC', 'FA', 'OF', 'YC', 'RC'];
    const cols: Json[] = keep.map((k) => sample.stats.find((x: Json) => x.abbreviation === k)).filter(Boolean);
    const played = roster.filter((x) => x.starter || x.subbedIn);
    team.categories = [
      {
        labels: cols.map((c) => c.abbreviation),
        descriptions: cols.map((c) => c.displayName),
        athletes: played.map((x) => {
          const vals = new Map<string, string>((x.stats ?? []).map((s: Json) => [s.abbreviation, String(s.displayValue)]));
          return toBoxAthlete(x, cols.map((c) => vals.get(c.abbreviation) ?? ''));
        }),
      },
    ];
  }

  teams.sort((a, b) => (a.homeAway === 'away' ? -1 : b.homeAway === 'away' ? 1 : 0));
  return {
    eventId,
    sport,
    league,
    state,
    statusText: st.shortDetail ?? st.detail ?? st.description ?? '',
    date: comp.date ?? summary?.header?.date ?? '',
    venue: summary?.gameInfo?.venue?.fullName,
    broadcast: broadcasts(summary),
    teams,
    odds: toOdds(summary?.pickcenter?.[0], comp.competitors),
    url: summary?.header?.links?.[0]?.href,
    preview: state === 'pre' ? toPreview(summary, sport, league, teams) : undefined,
    scoringPlays: state === 'pre' ? undefined : toScoringPlays(summary),
    plays: state === 'pre' ? undefined : toPlays(summary),
    shots: state === 'pre' || sport !== 'basketball' ? undefined : toShots(summary),
    situation: state === 'in' && sport === 'football' ? toSituation(summary) : undefined,
  };
}

const num = (v: Json): number | undefined => (v == null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));
const clean = (t: Json): string => String(t ?? '').replace(/\s+/g, ' ').trim();

/**
 * Scores from a summary. Athletes come from the matching play in the drives / play-by-play when ESPN
 * lists them there (it often doesn't for finished drives, so clients also match on the player's name).
 */
export function toScoringPlays(summary: Json): ScoringPlay[] | undefined {
  const list: Json[] = summary?.scoringPlays ?? [];
  // NBA, NHL, MLB…: no scoringPlays list, but the play-by-play flags every score.
  if (!list.length) return scoresFromPlays(summary?.plays ?? []);
  const people = new Map<string, string[]>();
  const plays: Json[] = [
    ...(summary?.drives?.previous ?? []).flatMap((d: Json) => d.plays ?? []),
    ...(summary?.drives?.current?.plays ?? []),
    ...(summary?.plays ?? []),
  ];
  for (const pl of plays) {
    const ids = (pl.participants ?? []).map((x: Json) => x.athlete?.id).filter(Boolean).map(String);
    if (pl.id && ids.length) people.set(String(pl.id), [...new Set<string>(ids)]);
  }
  // Football: the drive each score ended (ESPN's scoring-play id is the id of a play in that drive).
  const driveOf = new Map<string, ScoringDrive>();
  for (const d of [...(summary?.drives?.previous ?? []), ...(summary?.drives?.current ? [summary.drives.current] : [])]) {
    const dp: Json[] = d.plays ?? [];
    if (!dp.length) continue;
    const drive: ScoringDrive = {
      summary: clean(d.description) || undefined,
      plays: dp
        .filter((pl) => clean(pl.text))
        .map((pl) => ({ id: String(pl.id), period: Number(pl.period?.number) || 0, clock: pl.clock?.displayValue || undefined, text: clean(pl.text) })),
    };
    // Nothing to show (no play text, no summary): leave the score without a drive.
    if (!drive.plays.length && !drive.summary) continue;
    for (const pl of dp) if (pl.id != null) driveOf.set(String(pl.id), drive);
  }
  return list.map((x) => ({
    id: String(x.id),
    period: Number(x.period?.number) || 0,
    clock: x.clock?.displayValue || undefined,
    teamId: x.team?.id != null ? String(x.team.id) : undefined,
    drive: driveOf.get(String(x.id)),
    type: x.scoringType?.abbreviation ?? x.type?.abbreviation ?? x.type?.text,
    text: clean(x.text),
    awayScore: num(x.awayScore),
    homeScore: num(x.homeScore),
    athleteIds: people.get(String(x.id)) ?? (x.participants ?? []).map((p: Json) => p.athlete?.id).filter(Boolean).map(String),
  }));
}

const athleteIds = (pl: Json): string[] => [...new Set<string>((pl.participants ?? []).map((x: Json) => x.athlete?.id).filter(Boolean).map(String))];

function scoresFromPlays(list: Json[]): ScoringPlay[] | undefined {
  const scores = list.filter((x) => x.scoringPlay && clean(x.text));
  if (!scores.length) return undefined;
  return scores.map((x) => ({
    id: String(x.id),
    period: Number(x.period?.number) || 0,
    clock: x.clock?.displayValue || undefined,
    teamId: x.team?.id != null ? String(x.team.id) : undefined,
    // Basketball: "+2" / "+3" / "+1"; hockey and the rest: the play type ("Goal", "Home Run"…).
    type: x.scoreValue && /point|free throw|shot|layup|dunk|jumper/i.test(`${x.shortDescription ?? ''} ${x.type?.text ?? ''}`) ? `+${x.scoreValue}` : x.type?.text,
    text: clean(x.text),
    awayScore: num(x.awayScore),
    homeScore: num(x.homeScore),
    athleteIds: athleteIds(x),
  }));
}

/** Basketball shots from the floor with a real court spot (ESPN puts free throws at a huge negative sentinel). */
function toShots(summary: Json): CourtShot[] | undefined {
  const out: CourtShot[] = [];
  for (const x of summary?.plays ?? []) {
    const c = x.coordinate;
    if (!x.shootingPlay || !c || /free throw/i.test(x.type?.text ?? '')) continue;
    const cx = Number(c.x);
    const cy = Number(c.y);
    if (!(cx >= 0 && cx <= 50 && cy >= 0 && cy <= 47)) continue;
    out.push({
      id: String(x.id),
      x: cx,
      y: cy,
      teamId: x.team?.id != null ? String(x.team.id) : undefined,
      made: !!x.scoringPlay,
      value: Number(x.pointsAttempted) === 3 || /three point/i.test(x.text ?? '') ? 3 : 2,
      period: Number(x.period?.number) || 0,
    });
  }
  return out.length ? out : undefined;
}

const MAX_PLAYS = 150;

/**
 * The latest plays, newest first: ESPN's play-by-play (NBA, NHL, MLB…), the drives' plays
 * (football) or the match commentary (soccer). Capped so a live game's refresh stays small.
 */
export function toPlays(summary: Json): GamePlay[] | undefined {
  let raw: Json[] = summary?.plays ?? [];
  if (!raw.length) raw = [...(summary?.drives?.previous ?? []).flatMap((d: Json) => d.plays ?? []), ...(summary?.drives?.current?.plays ?? [])];
  if (raw.length) {
    const seen = new Set<string>();
    const out: GamePlay[] = [];
    for (const x of raw) {
      const text = clean(x.text);
      const id = String(x.id ?? x.sequenceNumber ?? out.length);
      if (!text || seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        period: Number(x.period?.number) || 0,
        clock: x.clock?.displayValue || undefined,
        teamId: x.team?.id != null ? String(x.team.id) : undefined,
        text,
        awayScore: num(x.awayScore),
        homeScore: num(x.homeScore),
        scoring: x.scoringPlay ? true : undefined,
        athleteIds: athleteIds(x),
      });
    }
    return out.length ? out.slice(-MAX_PLAYS).reverse() : undefined;
  }
  const commentary: Json[] = summary?.commentary ?? [];
  const out: GamePlay[] = commentary
    .filter((x) => clean(x.text))
    .map((x, i) => ({
      id: String(x.sequence ?? i),
      period: Number(x.play?.period?.number) || 0,
      clock: x.time?.displayValue || undefined,
      teamId: x.play?.team?.id != null ? String(x.play.team.id) : undefined,
      text: clean(x.text),
      scoring: x.play?.scoringPlay ? true : undefined,
      athleteIds: athleteIds(x.play ?? {}),
    }));
  return out.length ? out.slice(-MAX_PLAYS).reverse() : undefined;
}

/** Down, distance and ball spot after the latest play of the current drive. */
export function toSituation(summary: Json): FootballSituation | undefined {
  const drive = summary?.drives?.current;
  const last = drive?.plays?.at(-1);
  if (!last) return undefined;
  const end = last.end ?? {};
  const raw = num(end.down);
  const down = raw && raw >= 1 && raw <= 4 ? raw : undefined;
  const toGo = num(end.yardsToEndzone);
  return {
    possession: end.team?.id != null ? String(end.team.id) : drive.team?.id != null ? String(drive.team.id) : undefined,
    down,
    distance: down ? num(end.distance) : undefined,
    yardsToEndzone: toGo != null && toGo >= 0 && toGo <= 100 ? toGo : undefined,
    downDistanceText: down ? end.downDistanceText || undefined : undefined,
    possessionText: end.possessionText || undefined,
    isRedZone: toGo != null && toGo > 0 && toGo <= 20,
    // Skip timeouts, end-of-quarter markers and the like: show the last real snap or kick.
    lastPlay: clean([...drive.plays].reverse().find((pl: Json) => !/timeout|end of|two-minute|end period/i.test(pl.type?.text ?? ''))?.text) || undefined,
    drive: drive.description && !/^0 plays/.test(drive.description) ? drive.description : undefined,
  };
}

/** Where to watch, from a game summary: "ESPN, NBA League Pass" (networks once each). */
function broadcasts(summary: Json): string | undefined {
  const header: Json[] = summary?.header?.competitions?.[0]?.broadcasts ?? [];
  const names = [
    ...header.flatMap((b: Json) => b.media?.shortName ?? b.names ?? []),
    ...(summary?.broadcasts ?? []).map((b: Json) => b.media?.shortName ?? b.station),
  ].filter((n): n is string => typeof n === 'string' && !!n);
  return [...new Set(names)].join(', ') || undefined;
}

/** Match preview from a pre-game summary: leaders, injuries, form, win chances, series, headline. */
function toPreview(summary: Json, sport: string, league: string, teams: BoxScoreTeam[]): GamePreview {
  const comp = summary?.header?.competitions?.[0] ?? {};
  const athlete = (a: Json, team: TeamRef): PlayerSummary => ({
    id: String(a?.id),
    sport,
    league,
    name: a?.displayName ?? a?.fullName ?? '',
    shortName: a?.shortName,
    headshot: a?.headshot?.href ?? (typeof a?.headshot === 'string' ? a.headshot : undefined),
    position: a?.position?.abbreviation,
    jersey: a?.jersey,
    team,
  });
  const forTeam = <T,>(list: Json[] | undefined, id: string, pick: (x: Json) => T | undefined) => {
    const hit = (list ?? []).find((x: Json) => String(x.team?.id) === id);
    return hit ? pick(hit) : undefined;
  };
  const p = summary?.predictor;
  return {
    headline: summary?.article?.headline,
    description: summary?.article?.description,
    series: summary?.seasonseries?.[0]?.summary,
    broadcast: broadcasts(summary),
    teams: teams.map((t) => {
      const id = t.team.id;
      const c = (comp.competitors ?? []).find((x: Json) => String(x.team?.id ?? x.id) === id);
      const chance = p?.homeTeam?.id === id ? p.homeTeam.gameProjection : p?.awayTeam?.id === id ? p.awayTeam.gameProjection : undefined;
      return {
        teamId: id,
        winChance: chance != null && !Number.isNaN(Number(chance)) ? Number(chance) : undefined,
        splitRecord: c?.record?.find((r: Json) => r.type === (t.homeAway === 'home' ? 'home' : 'road'))?.summary,
        leaders:
          forTeam(summary?.leaders, id, (x) =>
            (x.leaders ?? [])
              .filter((l: Json) => l.leaders?.[0]?.athlete)
              .slice(0, 3)
              .map((l: Json) => ({ label: l.displayName ?? l.name, value: String(l.leaders[0].displayValue ?? ''), player: athlete(l.leaders[0].athlete, t.team) })),
          ) ?? [],
        injuries:
          forTeam(summary?.injuries, id, (x) =>
            (x.injuries ?? [])
              .filter((i: Json) => i.athlete?.id)
              .map((i: Json) => ({
                player: athlete(i.athlete, t.team),
                status: i.status ?? i.type?.description ?? '',
                detail: [i.details?.side, i.details?.type].filter(Boolean).join(' ') || undefined,
              })),
          ) ?? [],
        lastFive:
          forTeam(summary?.lastFiveGames, id, (x) =>
            (x.events ?? []).map((e: Json) => ({ result: e.gameResult, score: e.score, opponent: e.opponent?.abbreviation, atVs: e.atVs, date: e.gameDate })),
          ) ?? [],
      };
    }),
  };
}

export async function getBoxScore(sport: string, league: string, eventId: string): Promise<BoxScore> {
  if (isAA(league)) return aaBoxScore(eventId);
  const url = `${SITE}/${seg(sport)}/${seg(league)}/summary?event=${seg(eventId)}`;
  // Short cache: live games change by the second; finished ones are re-read rarely anyway.
  const summary = await cached(url, 15_000);
  if (!summary?.header) throw new UpstreamError('Game not found', 404);
  return toBoxScore(summary, sport, league, eventId);
}

// ---------------------------------------------------------------- upcoming schedule

const etDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Lines for one scheduled game: the scoreboard for its day has spread/O-U, the summary adds moneylines. */
async function oddsFor(sport: string, league: string, ev: Json): Promise<UpcomingGame['odds']> {
  const day = etDate.format(new Date(ev.date)).replaceAll('-', '');
  const board = await cached(`${SITE}/${seg(sport)}/${seg(league)}/scoreboard?dates=${day}`, 5 * MINUTE).catch(() => null);
  const match = (board?.events ?? []).find((e: Json) => String(e.id) === String(ev.id));
  let odds = toOdds(match?.competitions?.[0]?.odds?.[0], match?.competitions?.[0]?.competitors);
  if (odds && odds.awayMoneyline == null) {
    const summary = await cached(`${SITE}/${seg(sport)}/${seg(league)}/summary?event=${seg(String(ev.id))}`, 10 * MINUTE).catch(() => null);
    odds = toOdds(summary?.pickcenter?.[0], summary?.header?.competitions?.[0]?.competitors) ?? odds;
  }
  return odds;
}

/** A team's next scheduled games (soonest first), with betting lines where books have posted them. */
export async function getUpcomingGames(sport: string, league: string, teamId: string, limit = 10): Promise<UpcomingGame[]> {
  if (isAA(league)) return aaUpcoming(teamId, limit);
  const fixture = sport === 'soccer' ? '?fixture=true' : '';
  const data = await cachedStale(`${SITE}/${seg(sport)}/${seg(league)}/teams/${seg(teamId)}/schedule${fixture}`, 30 * MINUTE, STALE_OK);
  const now = Date.now();
  const events: Json[] = (data?.events ?? [])
    .filter((e: Json) => {
      const state = e.competitions?.[0]?.status?.type?.state;
      return state === 'pre' && new Date(e.date).getTime() > now - 6 * HOUR;
    })
    .sort((a: Json, b: Json) => String(a.date).localeCompare(String(b.date)))
    .slice(0, limit);

  return mapOdds(events, async (ev) => {
    const comp = ev.competitions[0];
    return {
      eventId: String(ev.id),
      date: ev.date,
      timeValid: comp.timeValid !== false,
      teamId,
      competitors: (comp.competitors ?? []).map((c: Json) => ({
        id: String(c.team?.id ?? c.id),
        abbreviation: c.team?.abbreviation,
        name: c.team?.displayName,
        logo: c.team?.logo ?? c.team?.logos?.[0]?.href,
        homeAway: c.homeAway,
      })),
      venue: comp.venue?.fullName,
      broadcast: comp.broadcasts?.[0]?.media?.shortName,
      seasonType: ev.seasonType?.name,
      odds: await oddsFor(sport, league, ev).catch(() => undefined),
    };
  });
}

/** A team's whole season (or fixture list): results, scores and the record after each game. */
export async function getTeamSchedule(sport: string, league: string, teamId: string): Promise<TeamSchedule> {
  if (isAA(league)) return aaTeamSchedule(teamId);
  const fixture = sport === 'soccer' ? '?fixture=true' : '';
  const [data, played] = await Promise.all([
    cached(`${SITE}/${seg(sport)}/${seg(league)}/teams/${seg(teamId)}/schedule${fixture}`, 10 * MINUTE),
    // Soccer's fixture list holds only games to come; the plain list holds the results.
    fixture ? cached(`${SITE}/${seg(sport)}/${seg(league)}/teams/${seg(teamId)}/schedule`, 10 * MINUTE).catch(() => null) : Promise.resolve(null),
  ]);
  if (!data?.team) throw new HttpError(404, 'Team not found');
  const t = data.team;
  const events: Json[] = [...(played?.events ?? []), ...(data.events ?? [])];
  const seen = new Set<string>();
  const games: (TeamScheduleGame & { _rank?: number })[] = [];
  for (const ev of events) {
    const id = String(ev.id);
    if (seen.has(id)) continue;
    seen.add(id);
    const comp = ev.competitions?.[0];
    const us = comp?.competitors?.find((c: Json) => String(c.team?.id ?? c.id) === String(t.id));
    const them = comp?.competitors?.find((c: Json) => c !== us);
    if (!us || !them) continue;
    const state = comp.status?.type?.state === 'in' ? 'in' : comp.status?.type?.state === 'post' ? 'post' : 'pre';
    const score = (c: Json) => (c.score == null ? undefined : String(typeof c.score === 'object' ? (c.score.displayValue ?? c.score.value) : c.score));
    const teamScore = state === 'pre' ? undefined : score(us);
    const oppScore = state === 'pre' ? undefined : score(them);
    let result: TeamScheduleGame['result'];
    if (state === 'post' && comp.status?.type?.completed !== false) {
      if (us.winner === true) result = 'W';
      else if (them.winner === true) result = 'L';
      else if (teamScore != null && teamScore === oppScore) result = 'T';
    }
    games.push({
      eventId: id,
      date: ev.date,
      timeValid: comp.timeValid !== false,
      state,
      statusText: comp.status?.type?.shortDetail,
      home: us.homeAway === 'home',
      opponent: {
        id: String(them.team?.id ?? them.id),
        name: them.team?.displayName ?? them.team?.name ?? '',
        abbreviation: them.team?.abbreviation,
        logo: them.team?.logo ?? them.team?.logos?.[0]?.href,
        color: them.team?.color,
        rank: pollRank(them.curatedRank?.current),
      },
      _rank: pollRank(us.curatedRank?.current),
      teamScore,
      oppScore,
      result,
      record: (us.record ?? []).find((r: Json) => r.type === 'total')?.displayValue,
      broadcast: comp.broadcasts?.[0]?.media?.shortName,
      seasonType: ev.seasonType?.name,
    });
  }
  games.sort((a, b) => a.date.localeCompare(b.date));
  // The team's current poll rank: as listed for its next game, or its last one.
  const near = games.find((g) => g.state !== 'post') ?? games[games.length - 1];
  const rank = (near as { _rank?: number } | undefined)?._rank;
  for (const g of games) delete (g as { _rank?: number })._rank;
  return {
    team: {
      id: String(t.id),
      name: t.displayName ?? t.name,
      abbreviation: t.abbreviation,
      logo: t.logo ?? t.logos?.[0]?.href,
      color: t.color,
      altColor: t.alternateColor,
      rank,
    },
    record: t.recordSummary,
    standing: t.standingSummary,
    season: data.season?.displayName,
    games,
  };
}

/** Small helper: map with at most 3 in flight (each may hit ESPN twice). */
async function mapOdds<T, R>(items: T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(3, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

// ---------------------------------------------------------------- lines for past games

// Small objects only (summaries are large): final scores and closing lines barely change.
const linesCache = new TtlCache(3000);

export function getGameLines(sport: string, league: string, eventId: string): Promise<GameLines> {
  // No betting lines for the minors.
  if (isAA(league)) return Promise.reject(new UpstreamError('No lines', 404));
  const url = `${SITE}/${seg(sport)}/${seg(league)}/summary?event=${seg(eventId)}`;
  return linesCache.get(url, 6 * HOUR, async () => {
    const summary = await getJson(url);
    const comp = summary?.header?.competitions?.[0] ?? {};
    const st = comp.status?.type?.state;
    const state: GameLines['state'] = st === 'in' ? 'in' : st === 'post' ? 'post' : 'pre';
    return {
      eventId,
      state,
      competitors: (comp.competitors ?? []).map((c: Json) => ({
        id: String(c.team?.id ?? c.id),
        abbreviation: c.team?.abbreviation,
        score: c.score?.displayValue ?? c.score,
        winner: c.winner,
        homeAway: c.homeAway,
      })),
      odds: toOdds(summary?.pickcenter?.[0], comp.competitors),
    };
  });
}

// ---------------------------------------------------------------- scoreboard

/** Networks that carry a game nationally in the US, for picking "top games". */
const NATIONAL = /\b(ESPN|ESPN2|ABC|TNT|TBS|NBC|CBS|FOX|FS1|Prime Video|NBA TV|NFL Network|MLB Network|NHL Network|truTV|Peacock|Netflix)\b/i;

/** Every game on a league's scoreboard for one ESPN date (YYYYMMDD, US Eastern). */
/** Last good month-long scoreboard per URL (brackets, league schedules). */
const monthBoards = new Map<string, Json>();

export async function getScoreboard(sport: string, league: string, date: string, ttlMs: number, extra = ''): Promise<ScoreboardGame[]> {
  if (isAA(league)) return aaScoreboard(date, ttlMs);
  // A month (YYYYMM) can hold hundreds of games; ESPN sends 100 unless asked.
  const more = date.length === 6 ? '&limit=1000' : '';
  const url = `${SITE}/${seg(sport)}/${seg(league)}/scoreboard?dates=${seg(date)}${more}${extra}`;
  // A month is a big download (several MB): give it time, and fall back to the last good copy if ESPN stalls.
  const board = more
    ? await cached(url, ttlMs, 30_000).then(
        (b) => (monthBoards.set(url, b), b),
        (err) => {
          const last = monthBoards.get(url);
          if (last) return last;
          throw err;
        },
      )
    : // A day: serve the last copy (up to 15 min old) while it refreshes, so no visitor waits on ESPN.
      await cachedStale(url, ttlMs, 15 * MINUTE);
  // College baseball teams come without a conference: tag them from the standings.
  const confOf = isCbb(league) ? await cbbConferenceIds() : undefined;
  return (board?.events ?? []).map((ev: Json): ScoreboardGame => {
    const comp = ev.competitions?.[0] ?? {};
    const st = ev.status?.type?.state ?? comp.status?.type?.state;
    const state: ScoreboardGame['state'] = st === 'in' ? 'in' : st === 'post' ? 'post' : 'pre';
    const networks: string[] = (comp.broadcasts ?? []).flatMap((b: Json) => b.names ?? []);
    const national = (comp.broadcasts ?? []).some((b: Json) => b.market === 'national') && networks.some((n) => NATIONAL.test(n));
    const rank = (c: Json) => {
      const r = Number(c.curatedRank?.current);
      return r >= 1 && r <= 25 ? r : undefined;
    };
    return {
      id: `${league}:${ev.id}`,
      eventId: String(ev.id),
      sport,
      league,
      date: ev.date,
      state,
      statusText: ev.status?.type?.shortDetail ?? ev.status?.type?.detail ?? '',
      competitors: (comp.competitors ?? []).map((c: Json) => ({
        id: String(c.team?.id ?? c.id),
        abbreviation: c.team?.abbreviation,
        name: c.team?.displayName,
        shortName: c.team?.shortDisplayName ?? c.team?.name,
        logo: c.team?.logo ?? c.team?.logos?.[0]?.href,
        color: c.team?.color,
        score: state === 'pre' ? undefined : (c.score?.displayValue ?? c.score),
        winner: c.winner,
        homeAway: c.homeAway,
        record: c.records?.find((r: Json) => r.type === 'total')?.summary ?? c.records?.[0]?.summary,
        rank: rank(c),
        conferenceId: c.team?.conferenceId ? String(c.team.conferenceId) : confOf?.get(String(c.team?.id ?? c.id)),
      })),
      broadcast: networks.length ? [...new Set(networks)].join(', ') : undefined,
      national: national || undefined,
      venue: comp.venue?.fullName,
      note: stageNote(ev.season?.slug) ?? comp.notes?.[0]?.headline,
      // ESPN usually drops lines once a game starts; keep them whenever it still sends them.
      odds: toOdds(comp.odds?.[0], comp.competitors),
      postseason: ev.season?.type === 3 || !!stageNote(ev.season?.slug) || undefined,
      series: comp.series?.competitors?.length
        ? {
            summary: comp.series.summary,
            completed: comp.series.completed,
            wins: Object.fromEntries(comp.series.competitors.map((c: Json) => [String(c.id), Number(c.wins) || 0])),
          }
        : undefined,
    };
  });
}

// ---------------------------------------------------------------- game days

/** ESPN keys a game to its US Eastern day, the same day `scoreboard?dates=` takes. */
const ET_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const etDay = (iso: string) => ET_DAY.format(new Date(iso)).replace(/-/g, '');

/**
 * Days (YYYYMMDD, Eastern) a league plays from yesterday through ~4 months out. Daily leagues list
 * them in their calendar; weekly ones (NFL, college football) list weeks, so read the next weeks' games.
 */
export async function getGameDays(sport: string, league: string): Promise<string[]> {
  if (isAA(league)) return aaGameDays();
  const base = `${SITE}/${seg(sport)}/${seg(league)}/scoreboard`;
  const raw = await cached(base, 6 * 60 * MINUTE);
  const lg = raw?.leagues?.[0] ?? {};
  const now = Date.now();
  // Back 15 days too, so the Games date strips (two weeks either side of today) can grey out empty days.
  const from = etDay(new Date(now - 15 * 86_400_000).toISOString());
  const to = etDay(new Date(now + 120 * 86_400_000).toISOString());
  const days = new Set<string>();
  const cal: Json[] = lg.calendar ?? [];
  if (cal.length && typeof cal[0] === 'string') {
    for (const d of cal as unknown as string[]) days.add(d.slice(0, 10).replace(/-/g, ''));
  } else {
    // Weeks overlapping the last 15 and next 45 days.
    const until = now + 45 * 86_400_000;
    const weeks = cal.flatMap((g: Json) =>
      (g.entries ?? [])
        .filter((w: Json) => Date.parse(w.endDate) >= now - 15 * 86_400_000 && Date.parse(w.startDate) <= until)
        .map((w: Json) => ({ type: g.value, week: w.value })),
    );
    const boards = await Promise.all(
      weeks.slice(0, 10).map((w: Json) => cached(`${base}?seasontype=${seg(String(w.type))}&week=${seg(String(w.week))}`, 6 * 60 * MINUTE).catch(() => null)),
    );
    for (const b of [raw, ...boards]) for (const ev of b?.events ?? []) if (ev.date) days.add(etDay(ev.date));
  }
  return [...days].filter((d) => d >= from && d <= to).sort();
}

// ---------------------------------------------------------------- injuries

/** A league's latest injury reports from ESPN, newest first. */
export async function getInjuries(sport: string, league: string): Promise<InjuryItem[]> {
  if (isAA(league)) return [];
  const raw = await cached(`${SITE}/${seg(sport)}/${seg(league)}/injuries`, 10 * MINUTE);
  const items: InjuryItem[] = [];
  for (const team of raw?.injuries ?? []) {
    for (const inj of team.injuries ?? []) {
      const a = inj.athlete;
      const link: string = a?.links?.[0]?.href ?? '';
      const id = link.match(/\/id\/(\d+)/)?.[1];
      const injury = toInjury({ injuries: [inj] });
      if (!a || !id || !injury) continue;
      items.push({
        id: String(inj.id ?? `${id}-${inj.date}`),
        league,
        player: {
          id,
          sport,
          league,
          name: a.displayName,
          shortName: a.shortName,
          headshot: a.headshot?.href,
          position: a.position?.abbreviation,
          team: a.team ? { id: String(a.team.id), name: a.team.displayName ?? team.displayName, abbreviation: a.team.abbreviation, logo: a.team.logos?.[0]?.href } : undefined,
        },
        injury,
      });
    }
  }
  return items.sort((x, y) => (y.injury.date ?? '').localeCompare(x.injury.date ?? '')).slice(0, 15);
}
