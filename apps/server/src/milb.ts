/**
 * Double-A baseball (Eastern, Southern and Texas Leagues) from the MLB Stats API (statsapi.mlb.com, sportId 12).
 * ESPN has no minor-league data, so every Double-A request the app makes is answered here, in the same
 * shapes the ESPN adapters return.
 */
import type {
  BoxScore,
  BoxScoreAthlete,
  BoxScoreCategory,
  BoxScoreTeam,
  CareerCategory,
  CareerStats,
  GameLog,
  GameLogEntry,
  PlayerDetail,
  PlayerSummary,
  Roster,
  ScoreboardGame,
  ScoreboardTeam,
  ScoringPlay,
  StatHighlight,
  Standings,
  StandingsColumn,
  TeamRef,
  TeamSchedule,
  TeamScheduleGame,
  TodayGame,
  TodayStatLine,
  UpcomingGame,
} from '@player-radar/shared';
import { TtlCache } from './cache';
import { HttpError } from './errors';
// espn.ts imports this module too: only use its exports inside functions (never at load time).
import { cached, getJson } from './espn';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

export const AA = 'double-a';
export const isAA = (league: string | undefined) => league === AA;

const API = 'https://statsapi.mlb.com/api/v1';
const SPORT = 12;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const logo = (teamId: string | number) => `https://www.mlbstatic.com/team-logos/${teamId}.svg`;
const headshot = (id: string | number) =>
  `https://img.mlbstatic.com/mlb-photos/image/upload/w_213,d_people:generic:headshot:silo:current.png,q_auto:best,f_auto/v1/people/${id}/headshot/milb/current`;

/** The Double-A season shown: this year's from April, last year's before that. */
export function aaSeason(now = new Date()): number {
  return now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** "20260515" → "2026-05-15". */
const dashed = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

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

// ---------------------------------------------------------------- teams

function toTeamRef(t: Json): TeamRef {
  return { id: String(t?.id ?? ''), name: t?.name ?? '', abbreviation: t?.abbreviation, logo: t?.id != null ? logo(t.id) : undefined };
}

/** Every Double-A team this season, by id (name, abbreviation, league, division). */
async function teamMap(): Promise<Map<string, Json>> {
  const data = await cached(`${API}/teams?sportId=${SPORT}&season=${aaSeason()}`, DAY);
  return new Map((data?.teams ?? []).map((t: Json) => [String(t.id), t]));
}

async function teamRef(id: string | number | undefined): Promise<TeamRef | undefined> {
  if (id == null) return undefined;
  const t = (await teamMap().catch(() => new Map<string, Json>())).get(String(id));
  return t ? toTeamRef(t) : { id: String(id), name: '', logo: logo(id) };
}

export async function aaTeams(): Promise<TeamRef[]> {
  return [...(await teamMap()).values()].map(toTeamRef).sort((a, b) => a.name.localeCompare(b.name));
}

const POS_GROUP: Record<string, string> = { Pitcher: 'Pitchers', 'Two-Way Player': 'Pitchers', Catcher: 'Catchers', Infielder: 'Infielders', Outfielder: 'Outfielders' };

export async function aaRoster(teamId: string): Promise<Roster> {
  const team = (await teamRef(teamId)) ?? { id: teamId, name: '' };
  const base = `${API}/teams/${encodeURIComponent(teamId)}/roster`;
  let raw = await cached(`${base}?rosterType=active`, HOUR).catch(() => null);
  // Between seasons the active roster is empty: show last season's.
  if (!raw?.roster?.length) raw = await cached(`${base}?rosterType=fullSeason&season=${aaSeason()}`, 6 * HOUR).catch(() => null);
  const groups = new Map<string, PlayerSummary[]>();
  for (const r of raw?.roster ?? []) {
    const g = POS_GROUP[r.position?.type] ?? 'Other';
    const list = groups.get(g) ?? [];
    list.push({
      id: String(r.person?.id),
      sport: 'baseball',
      league: AA,
      name: r.person?.fullName ?? '',
      headshot: headshot(r.person?.id),
      position: r.position?.abbreviation,
      jersey: r.jerseyNumber || undefined,
      team,
      active: true,
    });
    groups.set(g, list);
  }
  const order = ['Pitchers', 'Catchers', 'Infielders', 'Outfielders', 'Other'];
  return {
    team,
    groups: order.filter((g) => groups.has(g)).map((name) => ({ name, players: groups.get(name)!.sort((a, b) => a.name.localeCompare(b.name)) })),
  };
}

// ---------------------------------------------------------------- players: index, search

/** Everyone who played Double-A this season, with the Double-A team they were last on. */
async function playerIndex(): Promise<Map<string, PlayerSummary>> {
  const season = aaSeason();
  const [data, teams] = await Promise.all([cached(`${API}/sports/${SPORT}/players?season=${season}`, 12 * HOUR), teamMap().catch(() => new Map())]);
  const m = new Map<string, PlayerSummary>();
  for (const p of data?.people ?? []) {
    const t = teams.get(String(p.currentTeam?.id));
    m.set(String(p.id), {
      id: String(p.id),
      sport: 'baseball',
      league: AA,
      name: p.fullName ?? '',
      shortName: p.boxscoreName,
      headshot: headshot(p.id),
      position: p.primaryPosition?.abbreviation,
      jersey: p.primaryNumber ?? undefined,
      team: t ? toTeamRef(t) : undefined,
      active: p.active !== false,
    });
  }
  return m;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ');

export async function searchAA(q: string, limit = 25): Promise<PlayerSummary[]> {
  const terms = fold(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const out: PlayerSummary[] = [];
  for (const p of (await playerIndex().catch(() => new Map<string, PlayerSummary>())).values()) {
    const words = fold(p.name).split(/\s+/);
    if (terms.every((t) => words.some((w) => w.startsWith(t)))) out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

// ---------------------------------------------------------------- player page

const isPitcher = (p: Json) => p?.primaryPosition?.abbreviation === 'P';

const NAMES: Record<string, string> = {
  GP: 'Games Played',
  AB: 'At Bats',
  R: 'Runs',
  H: 'Hits',
  '2B': 'Doubles',
  HR: 'Home Runs',
  RBI: 'Runs Batted In',
  BB: 'Walks',
  K: 'Strikeouts',
  SB: 'Stolen Bases',
  AVG: 'Batting Average',
  OBP: 'On-Base Percentage',
  SLG: 'Slugging Percentage',
  OPS: 'On-Base Plus Slugging',
  W: 'Wins',
  L: 'Losses',
  SV: 'Saves',
  GS: 'Games Started',
  IP: 'Innings Pitched',
  ER: 'Earned Runs',
  ERA: 'Earned Run Average',
  WHIP: 'Walks + Hits per Inning',
};

const BAT_SEASON: [string, string][] = [
  ['GP', 'gamesPlayed'], ['AB', 'atBats'], ['R', 'runs'], ['H', 'hits'], ['2B', 'doubles'], ['HR', 'homeRuns'], ['RBI', 'rbi'],
  ['BB', 'baseOnBalls'], ['K', 'strikeOuts'], ['SB', 'stolenBases'], ['AVG', 'avg'], ['OBP', 'obp'], ['SLG', 'slg'], ['OPS', 'ops'],
];
const PITCH_SEASON: [string, string][] = [
  ['GP', 'gamesPlayed'], ['GS', 'gamesStarted'], ['W', 'wins'], ['L', 'losses'], ['SV', 'saves'], ['IP', 'inningsPitched'], ['H', 'hits'],
  ['ER', 'earnedRuns'], ['BB', 'baseOnBalls'], ['K', 'strikeOuts'], ['HR', 'homeRuns'], ['ERA', 'era'], ['WHIP', 'whip'],
];
const BAT_LOG: [string, string][] = [['AB', 'atBats'], ['R', 'runs'], ['H', 'hits'], ['RBI', 'rbi'], ['HR', 'homeRuns'], ['BB', 'baseOnBalls'], ['K', 'strikeOuts'], ['AVG', 'avg']];
const PITCH_LOG: [string, string][] = [['IP', 'inningsPitched'], ['H', 'hits'], ['R', 'runs'], ['ER', 'earnedRuns'], ['BB', 'baseOnBalls'], ['K', 'strikeOuts'], ['HR', 'homeRuns'], ['ERA', 'era']];

const cols = (spec: [string, string][], stat: Json) => spec.map(([, k]) => (stat?.[k] == null ? '—' : String(stat[k])));
const tableOf = (spec: [string, string][], rows: { name: string; values: string[] }[]) => ({
  labels: spec.map(([l]) => l),
  names: spec.map(([l]) => l),
  displayNames: spec.map(([l]) => NAMES[l] ?? l),
  rows,
});

/** The person with this season's Double-A stats (season totals and game log, hitting and pitching). */
function person(id: string): Promise<Json> {
  const season = aaSeason();
  return cached(
    `${API}/people/${encodeURIComponent(id)}?hydrate=currentTeam,stats(group=[hitting,pitching],type=[season,gameLog],sportId=${SPORT},season=${season})`,
    10 * MINUTE,
  ).then((d) => {
    const p = d?.people?.[0];
    if (!p) throw new HttpError(404, 'Player not found');
    return p;
  });
}

const splitsOf = (p: Json, type: string, group: string): Json[] =>
  (p?.stats ?? []).find((s: Json) => s.type?.displayName === type && s.group?.displayName === group)?.splits ?? [];

/** Pitchers by position; a two-way player by whichever they did more of. */
function kindOf(p: Json): 'hitting' | 'pitching' {
  if (isPitcher(p)) return 'pitching';
  if (p?.primaryPosition?.abbreviation === 'TWP') return splitsOf(p, 'gameLog', 'pitching').length > splitsOf(p, 'gameLog', 'hitting').length ? 'pitching' : 'hitting';
  return 'hitting';
}

/** "2004-10-07" → "10/7/2004" (ESPN's style). */
const dob = (d?: string) => {
  const m = d?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : undefined;
};

export async function aaPlayer(id: string): Promise<PlayerDetail> {
  const p = await person(id);
  const kind = kindOf(p);
  const season = splitsOf(p, 'season', kind);
  const last = season[season.length - 1];
  const known = (await playerIndex().catch(() => new Map<string, PlayerSummary>())).get(String(p.id));
  // Their Double-A team: from the season index, else the team on their latest Double-A stat line, else their current one.
  const team = known?.team ?? (last?.team?.id ? await teamRef(last.team.id) : undefined) ?? (p.currentTeam ? toTeamRef(p.currentTeam) : undefined);
  const s = last?.stat ?? {};
  const spec = kind === 'pitching' ? PITCH_SEASON : BAT_SEASON;
  const hl = (label: string, key: string): StatHighlight => ({ label, name: label, displayName: NAMES[label] ?? label, value: s[key] == null ? '—' : String(s[key]) });
  const highlights = last
    ? kind === 'pitching'
      ? [hl('ERA', 'era'), hl('K', 'strikeOuts'), hl('IP', 'inningsPitched'), hl('WHIP', 'whip')]
      : [hl('AVG', 'avg'), hl('HR', 'homeRuns'), hl('RBI', 'rbi'), hl('OPS', 'ops')]
    : [];
  const place = [p.birthCity, p.birthStateProvince ?? p.birthCountry].filter(Boolean).join(', ');
  return {
    id: String(p.id),
    sport: 'baseball',
    league: AA,
    name: p.fullName ?? '',
    shortName: p.boxscoreName,
    headshot: headshot(p.id),
    position: p.primaryPosition?.abbreviation,
    jersey: p.primaryNumber ?? known?.jersey,
    team,
    active: p.active !== false,
    age: p.currentAge,
    height: p.height,
    weight: p.weight ? `${p.weight} lbs` : undefined,
    birthPlace: place || undefined,
    birthDate: dob(p.birthDate),
    draftYear: Number(p.draftYear) || undefined,
    draft: p.draftYear ? String(p.draftYear) : undefined,
    debutYear: p.mlbDebutDate ? Number(String(p.mlbDebutDate).slice(0, 4)) : undefined,
    highlightsTitle: last ? `${aaSeason()} Double-A` : undefined,
    highlights,
    stats: last ? tableOf(spec, [{ name: `${aaSeason()} Double-A`, values: cols(spec, s) }]) : undefined,
    espnUrl: `https://www.milb.com/player/${p.nameSlug ?? p.id}`,
  };
}

export async function aaGameLog(id: string): Promise<GameLog> {
  const p = await person(id);
  const kind = kindOf(p);
  const spec = kind === 'pitching' ? PITCH_LOG : BAT_LOG;
  const teams = await teamMap().catch(() => new Map<string, Json>());
  const games: GameLogEntry[] = splitsOf(p, 'gameLog', kind).map((g: Json) => {
    const opp = teams.get(String(g.opponent?.id));
    return {
      eventId: String(g.game?.gamePk ?? ''),
      // Game logs give the day only: 7 pm Eastern keeps it on the right day in every US time zone.
      date: g.date ? `${g.date}T23:00:00Z` : '',
      atVs: g.isHome ? 'vs' : '@',
      result: g.isWin === true ? 'W' : g.isWin === false ? 'L' : undefined,
      opponent: opp ? toTeamRef(opp) : g.opponent ? { id: String(g.opponent.id), name: g.opponent.name ?? '', logo: logo(g.opponent.id) } : undefined,
      values: cols(spec, g.stat),
    };
  });
  games.sort((a, b) => b.date.localeCompare(a.date));
  return {
    season: `${aaSeason()} Double-A ${kind === 'pitching' ? 'Pitching' : 'Batting'}`,
    labels: spec.map(([l]) => l),
    names: spec.map(([l]) => l),
    displayNames: spec.map(([l]) => NAMES[l] ?? l),
    games,
  };
}

const LEVELS = ['DSL', 'CPX', 'ROK', 'A', 'A+', 'AA', 'AAA', 'MLB'];
const levelRank = (s: Json) => LEVELS.indexOf(s.sport?.abbreviation);
const LEVEL: Record<string, string> = { MLB: 'MLB', AAA: 'AAA', AA: 'AA', 'A+': 'A+', A: 'A', ROK: 'Rk', DSL: 'DSL', CPX: 'CPX' };

/** Every minor-league (and MLB) season, newest first: one table each for batting and pitching. */
export async function aaCareer(id: string): Promise<CareerStats> {
  const p = await person(id).catch(() => null);
  const groups: ('hitting' | 'pitching')[] = !p ? ['hitting'] : kindOf(p) === 'pitching' ? ['pitching'] : p.primaryPosition?.abbreviation === 'TWP' ? ['hitting', 'pitching'] : ['hitting'];
  const categories: CareerCategory[] = [];
  for (const group of groups) {
    const [minors, majors] = await Promise.all([
      cached(`${API}/people/${encodeURIComponent(id)}/stats?stats=yearByYear&group=${group}&leagueListId=milb_all&hydrate=team`, 6 * HOUR).catch(() => null),
      cached(`${API}/people/${encodeURIComponent(id)}/stats?stats=yearByYear&group=${group}&hydrate=team`, 6 * HOUR).catch(() => null),
    ]);
    // Each season's totals across levels come as a row without a team ("Minors"): keep the per-team rows.
    const splits: Json[] = [...(minors?.stats?.[0]?.splits ?? []), ...(majors?.stats?.[0]?.splits ?? [])].filter((s) => s.team?.id);
    if (!splits.length) continue;
    const spec = group === 'pitching' ? PITCH_SEASON : BAT_SEASON;
    const seen = new Set<string>();
    const rows = splits
      .filter((s) => {
        const k = `${s.season}|${s.team.id}|${s.sport?.abbreviation}`;
        return seen.has(k) ? false : (seen.add(k), true);
      })
      // Newest season first; within a season, the highest level first.
      .sort((a, b) => Number(b.season) - Number(a.season) || levelRank(b) - levelRank(a))
      .map((s) => ({ name: String(s.season), values: [`${s.team.abbreviation ?? s.team.name ?? ''} (${LEVEL[s.sport?.abbreviation] ?? s.sport?.abbreviation ?? ''})`, ...cols(spec, s.stat)] }));
    const t = tableOf(spec, rows);
    categories.push({
      name: group,
      title: group === 'pitching' ? 'Pitching' : 'Batting',
      table: { labels: ['Team', ...t.labels], names: ['team', ...t.names], displayNames: ['Team', ...t.displayNames], rows },
    });
  }
  return { categories };
}

// ---------------------------------------------------------------- games

function stateOf(g: Json): 'pre' | 'in' | 'post' {
  const a = g?.status?.abstractGameState;
  if (a === 'Live') return 'in';
  if (a === 'Final') return 'post';
  return /postponed|cancel|suspend/i.test(g?.status?.detailedState ?? '') ? 'post' : 'pre';
}

const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

function statusText(g: Json, ls: Json): string {
  const st = g?.status ?? {};
  const state = stateOf(g);
  if (state === 'in') {
    const inning = Number(ls?.currentInning);
    if (!inning) return st.detailedState ?? 'In Progress';
    const half = ls?.inningState === 'Top' ? 'Top' : ls?.inningState === 'Middle' ? 'Mid' : ls?.inningState === 'End' ? 'End' : 'Bot';
    return `${half} ${ord(inning)}`;
  }
  if (state === 'post') {
    if (st.detailedState && !/^(Final|Game Over|Completed Early)/i.test(st.detailedState)) return st.detailedState;
    const n = (ls?.innings ?? []).length;
    // Double-A doubleheaders are seven innings: like ESPN, only say so for extra or short games.
    return n && n !== 9 && n !== (Number(ls?.scheduledInnings) || 9) ? `Final/${n}` : 'Final';
  }
  return st.detailedState === 'Scheduled' ? '' : (st.detailedState ?? '');
}

async function toScoreboardGame(g: Json, teams: Map<string, Json>): Promise<ScoreboardGame> {
  const state = stateOf(g);
  const side = (homeAway: 'home' | 'away'): ScoreboardTeam => {
    const s = g.teams?.[homeAway] ?? {};
    const t = teams.get(String(s.team?.id)) ?? s.team ?? {};
    const rec = s.leagueRecord;
    return {
      id: String(s.team?.id ?? ''),
      abbreviation: t.abbreviation,
      name: t.name,
      shortName: t.teamName ?? t.clubName,
      logo: s.team?.id != null ? logo(s.team.id) : undefined,
      score: state === 'pre' || s.score == null ? undefined : String(s.score),
      winner: s.isWinner,
      homeAway,
      record: rec ? `${rec.wins}-${rec.losses}` : undefined,
      // The Games page's league filter (Eastern / Southern / Texas League) works like college conferences.
      conferenceId: t.league?.id != null ? String(t.league.id) : undefined,
    };
  };
  const post = g.gameType && g.gameType !== 'R';
  return {
    id: `${AA}:${g.gamePk}`,
    eventId: String(g.gamePk),
    sport: 'baseball',
    league: AA,
    date: g.gameDate,
    state,
    statusText: statusText(g, g.linescore),
    competitors: [side('away'), side('home')],
    venue: g.venue?.name,
    note: post ? g.seriesDescription : undefined,
    postseason: post || undefined,
  };
}

/** The schedule for a day ("20260515") or a month ("202605"), as scoreboard games. */
export async function aaScoreboard(date: string, ttlMs: number): Promise<ScoreboardGame[]> {
  let range: string;
  if (/^\d{8}$/.test(date)) range = `date=${dashed(date)}`;
  else if (/^\d{6}$/.test(date)) {
    const y = Number(date.slice(0, 4));
    const m = Number(date.slice(4, 6));
    range = `startDate=${y}-${String(m).padStart(2, '0')}-01&endDate=${ymd(new Date(Date.UTC(y, m, 0)))}`;
  } else return [];
  const [data, teams] = await Promise.all([cached(`${API}/schedule?sportId=${SPORT}&${range}&hydrate=team,linescore`, ttlMs), teamMap().catch(() => new Map())]);
  const games: Json[] = (data?.dates ?? []).flatMap((d: Json) => d.games ?? []);
  return Promise.all(games.map((g) => toScoreboardGame(g, teams)));
}

/** Days with Double-A games from 15 days back to 120 ahead (the Games date strip). */
export async function aaGameDays(): Promise<string[]> {
  const now = Date.now();
  const from = ymd(new Date(now - 15 * DAY));
  const to = ymd(new Date(now + 120 * DAY));
  const data = await cached(`${API}/schedule?sportId=${SPORT}&startDate=${from}&endDate=${to}&fields=dates,date,totalGames`, 6 * HOUR);
  return (data?.dates ?? []).filter((d: Json) => d.totalGames > 0).map((d: Json) => String(d.date).replace(/-/g, ''));
}

// ---------------------------------------------------------------- box score

const BAT_BOX: [string, (s: Json, season: Json) => unknown][] = [
  ['H-AB', (s) => `${s.hits ?? 0}-${s.atBats ?? 0}`],
  ['AB', (s) => s.atBats],
  ['R', (s) => s.runs],
  ['H', (s) => s.hits],
  ['RBI', (s) => s.rbi],
  ['HR', (s) => s.homeRuns],
  ['BB', (s) => s.baseOnBalls],
  ['K', (s) => s.strikeOuts],
  ['AVG', (_s, season) => season?.avg],
  ['OBP', (_s, season) => season?.obp],
  ['SLG', (_s, season) => season?.slg],
];
const PITCH_BOX: [string, (s: Json, season: Json) => unknown][] = [
  ['IP', (s) => s.inningsPitched],
  ['H', (s) => s.hits],
  ['R', (s) => s.runs],
  ['ER', (s) => s.earnedRuns],
  ['BB', (s) => s.baseOnBalls],
  ['K', (s) => s.strikeOuts],
  ['HR', (s) => s.homeRuns],
  ['PC-ST', (s) => (s.numberOfPitches != null ? `${s.numberOfPitches}-${s.strikes ?? 0}` : undefined)],
  ['ERA', (_s, season) => season?.era],
];
const DESC: Record<string, string> = { 'H-AB': 'Hits - At Bats', 'PC-ST': 'Pitches - Strikes', ...NAMES };

function boxCategory(name: string, spec: typeof BAT_BOX, ids: number[], players: Json, group: 'batting' | 'pitching', totals?: Json): BoxScoreCategory {
  const athletes: BoxScoreAthlete[] = [];
  for (const id of ids) {
    const pl = players?.[`ID${id}`];
    const s = pl?.stats?.[group];
    if (!pl || !s || !Object.keys(s).length) continue;
    const order = String(pl.battingOrder ?? '');
    athletes.push({
      id: String(id),
      name: pl.person?.fullName ?? '',
      shortName: pl.person?.boxscoreName,
      headshot: headshot(id),
      position: group === 'pitching' ? 'P' : pl.position?.abbreviation,
      jersey: pl.jerseyNumber || undefined,
      // "100", "200"… start; "101" is the first sub in that spot.
      starter: group === 'pitching' ? athletes.length === 0 : order.endsWith('00'),
      stats: spec.map(([, f]) => {
        const v = f(s, pl.seasonStats?.[group]);
        return v == null ? '—' : String(v);
      }),
    });
  }
  return {
    name,
    labels: spec.map(([l]) => l),
    descriptions: spec.map(([l]) => DESC[l] ?? l),
    athletes,
    totals: totals ? spec.map(([l, f]) => (['AVG', 'OBP', 'SLG', 'ERA'].includes(l) ? '' : String(f(totals, {}) ?? ''))) : undefined,
  };
}

const boxes = new TtlCache(3000);

/** A game's box score, line score and scoring plays from its live feed. */
export async function aaBoxScore(gamePk: string, ttlMs = 15_000): Promise<BoxScore> {
  const url = `https://statsapi.mlb.com/api/v1.1/game/${encodeURIComponent(gamePk)}/feed/live`;
  const feed = await cached(url, ttlMs).catch(() => null);
  if (!feed?.gameData) throw new HttpError(404, 'Game not found');
  return feedToBox(feed, gamePk);
}

function feedToBox(feed: Json, gamePk: string): BoxScore {
  const gd = feed.gameData;
  const ls = feed.liveData?.linescore ?? {};
  const box = feed.liveData?.boxscore?.teams ?? {};
  const g = { status: gd.status, linescore: ls };
  const state = stateOf(g);
  const teams: BoxScoreTeam[] = (['away', 'home'] as const).map((side) => {
    const t = gd.teams?.[side] ?? {};
    const b = box[side] ?? {};
    const rec = t.record;
    return {
      team: toTeamRef(t),
      homeAway: side,
      score: state === 'pre' ? undefined : String(ls.teams?.[side]?.runs ?? 0),
      winner: state === 'post' ? (ls.teams?.[side]?.runs ?? 0) > (ls.teams?.[side === 'home' ? 'away' : 'home']?.runs ?? 0) : undefined,
      record: rec ? `${rec.wins}-${rec.losses}` : undefined,
      linescores: (ls.innings ?? []).map((i: Json) => (i[side]?.runs == null ? '' : String(i[side].runs))),
      categories:
        state === 'pre'
          ? []
          : [
              boxCategory('Batting', BAT_BOX, b.batters ?? [], b.players, 'batting', b.teamStats?.batting),
              boxCategory('Pitching', PITCH_BOX, b.pitchers ?? [], b.players, 'pitching', b.teamStats?.pitching),
            ].filter((c) => c.athletes.length),
    };
  });
  const awayId = teams[0].team.id;
  const homeId = teams[1].team.id;
  const all: Json[] = feed.liveData?.plays?.allPlays ?? [];
  const scoringPlays: ScoringPlay[] = (feed.liveData?.plays?.scoringPlays ?? [])
    .map((i: number) => all[i])
    .filter(Boolean)
    .map(
      (p: Json): ScoringPlay => ({
        id: `${gamePk}-${p.about?.atBatIndex}`,
        period: Number(p.about?.inning) || 0,
        teamId: p.about?.halfInning === 'top' ? awayId : homeId,
        type: p.result?.event,
        text: p.result?.description ?? '',
        awayScore: p.result?.awayScore,
        homeScore: p.result?.homeScore,
        athleteIds: [...new Set([p.matchup?.batter?.id, ...(p.runners ?? []).map((r: Json) => r.details?.runner?.id)].filter((x) => x != null).map(String))],
      }),
    );
  return {
    eventId: String(gamePk),
    sport: 'baseball',
    league: AA,
    state,
    statusText: statusText(g, ls) || 'Scheduled',
    date: gd.datetime?.dateTime ?? '',
    venue: gd.venue?.name,
    teams,
    url: `https://www.milb.com/gameday/${gamePk}`,
    scoringPlays: state === 'pre' ? undefined : scoringPlays,
  };
}

/** Finished games' box scores between two days (inclusive), for the Trending week. */
export async function aaFinishedBoxes(fromDay: string, toDay: string, before?: () => Promise<void>): Promise<BoxScore[]> {
  const today = ymd(new Date());
  const data = await cached(`${API}/schedule?sportId=${SPORT}&startDate=${fromDay}&endDate=${toDay}`, toDay >= today ? 5 * MINUTE : HOUR).catch(() => null);
  const pks: string[] = (data?.dates ?? [])
    .flatMap((d: Json) => d.games ?? [])
    .filter((g: Json) => stateOf(g) === 'post' && g.status?.abstractGameState === 'Final' && !/postponed|cancel/i.test(g.status?.detailedState ?? ''))
    .map((g: Json) => String(g.gamePk));
  const out = await mapLimit([...new Set(pks)], 2, async (pk) => {
    const url = `https://statsapi.mlb.com/api/v1.1/game/${pk}/feed/live`;
    if (before) await before();
    // Finished games don't change: keep their boxes a day.
    return boxes.get(url, DAY, async () => feedToBox(await getJson(url, 20_000), pk)).catch(() => null);
  });
  return out.filter((b): b is BoxScore => !!b);
}

// ---------------------------------------------------------------- team schedule, upcoming, today

async function teamGames(teamId: string): Promise<Json[]> {
  const season = aaSeason();
  const data = await cached(`${API}/schedule?sportId=${SPORT}&teamId=${encodeURIComponent(teamId)}&season=${season}&hydrate=team,linescore`, 30 * MINUTE);
  let games: Json[] = (data?.dates ?? []).flatMap((d: Json) => d.games ?? []);
  // Before Opening Day the new season's schedule is already out: add it for "upcoming".
  if (!games.some((g) => stateOf(g) === 'pre')) {
    const next = await cached(`${API}/schedule?sportId=${SPORT}&teamId=${encodeURIComponent(teamId)}&season=${season + 1}&hydrate=team,linescore`, 6 * HOUR).catch(() => null);
    games = [...games, ...(next?.dates ?? []).flatMap((d: Json) => d.games ?? [])];
  }
  // Doubleheaders and resumed games can list a game twice.
  const seen = new Set<string>();
  return games.filter((g) => (seen.has(String(g.gamePk)) ? false : (seen.add(String(g.gamePk)), true)));
}

export async function aaTeamSchedule(teamId: string): Promise<TeamSchedule> {
  const [games, teams, standings] = await Promise.all([teamGames(teamId), teamMap().catch(() => new Map<string, Json>()), aaStandings().catch(() => null)]);
  const season = String(aaSeason());
  const list: TeamScheduleGame[] = games
    .filter((g) => String(g.season ?? season) === season)
    .map((g): TeamScheduleGame => {
      const home = String(g.teams?.home?.team?.id) === teamId;
      const me = g.teams?.[home ? 'home' : 'away'] ?? {};
      const them = g.teams?.[home ? 'away' : 'home'] ?? {};
      const state = stateOf(g);
      const played = state === 'post' && me.score != null;
      const opp = teams.get(String(them.team?.id)) ?? them.team;
      return {
        eventId: String(g.gamePk),
        date: g.gameDate,
        timeValid: g.status?.startTimeTBD !== true,
        state,
        statusText: statusText(g, g.linescore) || undefined,
        home,
        opponent: toTeamRef(opp),
        teamScore: played ? String(me.score) : undefined,
        oppScore: played ? String(them.score) : undefined,
        result: played ? (me.isWinner ? 'W' : them.isWinner ? 'L' : undefined) : undefined,
        record: played && me.leagueRecord ? `${me.leagueRecord.wins}-${me.leagueRecord.losses}` : undefined,
        seasonType: g.gameType === 'R' ? 'Regular Season' : 'Postseason',
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  let standing: string | undefined;
  for (const grp of standings?.groups ?? []) {
    const i = grp.rows.findIndex((r) => r.team.id === teamId);
    if (i >= 0) standing = `${ord(i + 1)} in ${grp.name}`;
  }
  // The regular season's record (a playoff run would otherwise show as "2-0").
  const lastRec = [...list].reverse().find((g) => g.record && g.seasonType === 'Regular Season')?.record;
  return { team: (await teamRef(teamId)) ?? { id: teamId, name: '' }, record: lastRec, standing, season, games: list };
}

export async function aaUpcoming(teamId: string, limit = 10): Promise<UpcomingGame[]> {
  const now = Date.now();
  return (await teamGames(teamId))
    .filter((g) => stateOf(g) === 'pre' && new Date(g.gameDate).getTime() > now - 6 * HOUR)
    .sort((a, b) => String(a.gameDate).localeCompare(String(b.gameDate)))
    .slice(0, limit)
    .map((g) => ({
      eventId: String(g.gamePk),
      date: g.gameDate,
      timeValid: g.status?.startTimeTBD !== true,
      teamId,
      competitors: (['away', 'home'] as const).map((side) => {
        const t = g.teams?.[side]?.team ?? {};
        return { id: String(t.id ?? ''), abbreviation: t.abbreviation, name: t.name, logo: t.id != null ? logo(t.id) : undefined, homeAway: side };
      }),
      venue: g.venue?.name,
      seasonType: g.gameType === 'R' ? 'Regular Season' : 'Postseason',
    }));
}

/** A tracked player's Double-A games in a time window, with their box-score lines once the game starts. */
export async function aaGamesInWindow(player: PlayerSummary, teamId: string, from: Date, to: Date): Promise<TodayGame[]> {
  const data = await cached(
    `${API}/schedule?sportId=${SPORT}&teamId=${encodeURIComponent(teamId)}&startDate=${ymd(new Date(from.getTime() - DAY))}&endDate=${ymd(new Date(to.getTime() + DAY))}&hydrate=team,linescore`,
    30_000,
  ).catch(() => null);
  const games: Json[] = (data?.dates ?? []).flatMap((d: Json) => d.games ?? []).filter((g: Json) => {
    const t = new Date(g.gameDate).getTime();
    return stateOf(g) === 'in' || (t >= from.getTime() && t < to.getTime());
  });
  return Promise.all(
    games.map(async (g): Promise<TodayGame> => {
      const state = stateOf(g);
      let stats: TodayStatLine[] = [];
      let found = false;
      if (state !== 'pre') {
        const box = await aaBoxScore(String(g.gamePk), state === 'in' ? 15_000 : 10 * MINUTE).catch(() => null);
        for (const t of box?.teams ?? []) {
          for (const c of t.categories) {
            const a = c.athletes.find((x) => x.id === player.id);
            if (!a) continue;
            found = true;
            stats.push({ category: c.name, labels: c.labels, values: a.stats });
          }
        }
        if (stats.length === 1) stats = [{ ...stats[0], category: undefined }];
      }
      return {
        id: `${AA}:${player.id}:${g.gamePk}`,
        eventId: String(g.gamePk),
        player,
        state,
        date: g.gameDate,
        statusText: statusText(g, g.linescore),
        competitors: (['away', 'home'] as const).map((side) => {
          const s = g.teams?.[side] ?? {};
          return {
            id: String(s.team?.id ?? ''),
            abbreviation: s.team?.abbreviation,
            name: s.team?.name,
            logo: s.team?.id != null ? logo(s.team.id) : undefined,
            score: state === 'pre' || s.score == null ? undefined : String(s.score),
            winner: s.isWinner,
            homeAway: side,
          };
        }),
        teamId,
        stats,
        didNotPlay: (state === 'post' && !found) || undefined,
        url: `https://www.milb.com/gameday/${g.gamePk}`,
      };
    }),
  );
}

// ---------------------------------------------------------------- standings

const COLUMNS: StandingsColumn[] = [
  { key: 'wins', label: 'W' },
  { key: 'losses', label: 'L' },
  { key: 'winPercent', label: 'PCT' },
  { key: 'gamesBehind', label: 'GB' },
  { key: 'Last Ten Games', label: 'L10' },
  { key: 'streak', label: 'STRK' },
];

const LEAGUE_SHORT: Record<string, string> = { 'Eastern League': 'Eastern', 'Southern League': 'Southern', 'Texas League': 'Texas' };

/** Standings by division (Eastern League Northeast, …), with the three leagues as the Games page filter. */
export async function aaStandings(): Promise<Standings> {
  const season = aaSeason();
  const [teams, divisions] = await Promise.all([teamMap(), cached(`${API}/divisions?sportId=${SPORT}`, DAY).catch(() => null)]);
  const leagueIds = [...new Set([...teams.values()].map((t) => t.league?.id).filter(Boolean))];
  const data = await cached(`${API}/standings?leagueId=${leagueIds.join(',')}&season=${season}&standingsTypes=regularSeason`, 15 * MINUTE);
  const divName = new Map<string, string>((divisions?.divisions ?? []).map((d: Json) => [String(d.id), d.name ?? d.nameShort]));
  const groups = (data?.records ?? []).map((r: Json) => {
    const leagueId = String(r.league?.id ?? '');
    const rows = (r.teamRecords ?? []).map((tr: Json) => {
      const t = teams.get(String(tr.team?.id)) ?? tr.team;
      const l10 = (tr.records?.splitRecords ?? []).find((x: Json) => x.type === 'lastTen');
      return {
        team: toTeamRef(t),
        seed: Number(tr.divisionRank) || undefined,
        clinch: tr.clinchIndicator || undefined,
        stats: {
          wins: String(tr.wins ?? ''),
          losses: String(tr.losses ?? ''),
          winPercent: String(tr.winningPercentage ?? ''),
          gamesBehind: String(tr.gamesBack ?? ''),
          'Last Ten Games': l10 ? `${l10.wins}-${l10.losses}` : '',
          streak: tr.streak?.streakCode ?? '',
        },
      };
    });
    const name = divName.get(String(r.division?.id)) ?? teams.get(String(r.teamRecords?.[0]?.team?.id))?.division?.name ?? 'Division';
    return { name, conferenceId: leagueId, rows };
  });
  if (!groups.length) throw new HttpError(404, 'No standings for this league');
  const leagues = new Map<string, string>();
  for (const t of teams.values()) if (t.league?.id) leagues.set(String(t.league.id), t.league.name ?? '');
  return {
    league: AA,
    season: String(season),
    columns: COLUMNS,
    groups,
    conferences: [...leagues].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => ({ id, name, short: LEAGUE_SHORT[name] ?? name })),
  };
}
