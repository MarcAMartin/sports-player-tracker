/**
 * College baseball (NCAA Division I) on top of ESPN's `baseball/college-baseball` feeds.
 *
 * ESPN has its scoreboards, box scores, rosters, team schedules and standings, but not the rest:
 *   - its player search doesn't index college baseball, and its rosters list every past player → a name index
 *     built from box scores (who played, for whom, latest game first), saved in the data folder;
 *   - athlete `stats` / `gamelog` return errors → each player's game log is rebuilt from their team's
 *     box scores, and the season line comes from it (ESPN's boxes carry season-to-date AVG/OBP/SLG/ERA);
 *   - scoreboard teams carry no conference → filled in from the standings, which split by conference
 *     only when asked for `group=26&level=3`.
 */
import type { GameLog, GameLogEntry, PlayerDetail, PlayerSummary, Roster, StatHighlight, StatTable, TeamRef } from '@player-radar/shared';
import { existsSync, readFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { whenQuiet } from './activity';
import { TtlCache } from './cache';
// espn.ts imports this module too: only use its exports inside functions (never at load time).
import { cached, getJson, toTeam } from './espn';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

export const CBB = 'college-baseball';
export const isCbb = (league: string | undefined) => league === CBB;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const BASE = `https://site.api.espn.com/apis/site/v2/sports/baseball/${CBB}`;
const STANDINGS = `https://site.api.espn.com/apis/v2/sports/baseball/${CBB}/standings?group=26&level=3`;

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

// ---------------------------------------------------------------- conferences

const teamCount = (data: Json) => (data?.children ?? []).reduce((n: number, c: Json) => n + (c.standings?.entries?.length ?? 0), 0);

/**
 * Standings split by conference: this season's, or last season's while the new one hasn't filled in
 * (ESPN lists a conference's teams only once they've played).
 */
export async function cbbStandings(): Promise<Json> {
  const now = await cached(STANDINGS, 6 * HOUR);
  if (teamCount(now) >= 100) return now;
  const year = Number(now?.season?.year) || new Date().getFullYear() + (new Date().getMonth() >= 6 ? 1 : 0);
  const prev = await cached(`${STANDINGS}&season=${year - 1}`, DAY).catch(() => null);
  return teamCount(prev) > teamCount(now) ? prev : now;
}

/** Team id → conference id, for tagging scoreboard games (the Games page conference filter). */
export async function cbbConferenceIds(): Promise<Map<string, string>> {
  const data = await cbbStandings().catch(() => null);
  const m = new Map<string, string>();
  for (const c of data?.children ?? []) for (const e of c.standings?.entries ?? []) if (e.team?.id != null) m.set(String(e.team.id), String(c.id));
  return m;
}

// ---------------------------------------------------------------- player index (search, teams), from box scores

/**
 * ESPN's college baseball rosters are cumulative lists of everyone who ever played for the school (LSU's has Alex
 * Bregman), so who plays where comes from box scores instead: every athlete in every game since last February,
 * with the team and position of their latest game. Saved to the data folder; the first run reads last season's
 * ~4,000 games once (gzipped ~28 KB each), then each new day's games.
 */
interface Known {
  n: string;
  s?: string;
  j?: string;
  p?: string;
  t: TeamRef;
  /** Date of the latest game seen (ISO). */
  d: string;
}
const known = new Map<string, Known>();
const doneDays = new Set<string>();
let indexFile: string | undefined;
let backfilling = false;

const asSummary = (id: string, k: Known): PlayerSummary => ({
  id,
  sport: 'baseball',
  league: CBB,
  name: k.n,
  shortName: k.s,
  position: k.p,
  jersey: k.j,
  team: k.t,
  active: true,
});

/** A player as their latest box score lists them. */
export function cbbKnown(id: string): PlayerSummary | undefined {
  const k = known.get(id);
  return k ? asSummary(id, k) : undefined;
}

/** Note every athlete in a game summary (box score page, trending, game logs and the backfill all pass through here). */
export function rememberCbbTeams(summary: Json): void {
  const date: string = summary?.header?.competitions?.[0]?.date ?? '';
  for (const team of summary?.boxscore?.players ?? []) {
    const t = toTeam(team.team);
    if (!t) continue;
    const ref: TeamRef = { id: t.id, name: t.name, abbreviation: t.abbreviation, logo: t.logo, color: t.color };
    for (const cat of team.statistics ?? [])
      for (const a of cat.athletes ?? []) {
        const at = a.athlete;
        if (at?.id == null) continue;
        const id = String(at.id);
        const prev = known.get(id);
        if (prev && prev.d > date) continue;
        const pos = a.position?.abbreviation ?? at.position?.abbreviation;
        known.set(id, {
          n: at.displayName ?? at.fullName ?? prev?.n ?? '',
          s: at.shortName ?? prev?.s,
          j: at.jersey ?? prev?.j,
          // ESPN marks most college baseball players "UN" (unknown); box scores say P for pitchers.
          p: pos && pos !== 'UN' ? pos : prev?.p,
          t: ref,
          d: date || prev?.d || '',
        });
      }
  }
}

function loadIndex(): void {
  if (!indexFile || !existsSync(indexFile)) return;
  try {
    const raw = JSON.parse(readFileSync(indexFile, 'utf8'));
    // Players not seen for 18 months have left college baseball.
    const cutoff = new Date(Date.now() - 548 * DAY).toISOString();
    for (const [id, k] of Object.entries((raw.players ?? {}) as Record<string, Known>)) if (k.d >= cutoff) known.set(id, k);
    for (const d of raw.days ?? []) doneDays.add(String(d));
  } catch (err) {
    console.warn('College baseball index unreadable, rebuilding:', (err as Error).message);
  }
}

async function saveIndex(): Promise<void> {
  if (!indexFile) return;
  const tmp = `${indexFile}.tmp`;
  await writeFile(tmp, JSON.stringify({ days: [...doneDays].sort(), players: Object.fromEntries(known) }));
  await rename(tmp, indexFile);
}

const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');

/** Read every finished day's games not read yet: February through July of last season (until July) and this one. */
async function backfill(): Promise<void> {
  if (backfilling) return;
  backfilling = true;
  try {
    const now = new Date();
    const firstYear = now.getUTCMonth() < 6 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
    // Games two days back and older are final (late West Coast games, suspended ones finished the next day).
    const until = Date.now() - 2 * DAY;
    for (let t = Date.UTC(firstYear, 1, 1); t <= until; t += DAY) {
      const month = new Date(t).getUTCMonth();
      if (month < 1 || month > 6) continue;
      const day = dayKey(t);
      if (doneDays.has(day)) continue;
      await whenQuiet();
      const board = await getJson(`${BASE}/scoreboard?dates=${day}&limit=300`, 20_000).catch(() => null);
      if (!board) continue;
      const ids: string[] = (board.events ?? []).filter((e: Json) => e.status?.type?.state === 'post').map((e: Json) => String(e.id));
      let ok = true;
      await mapLimit(ids, 2, async (id) => {
        await whenQuiet();
        const summary = await getJson(`${BASE}/summary?event=${encodeURIComponent(id)}`, 20_000).catch(() => null);
        if (summary) rememberCbbTeams(summary);
        else ok = false;
      });
      if (ok) {
        doneDays.add(day);
        await saveIndex().catch((err) => console.warn('College baseball index not saved:', (err as Error).message));
      }
    }
  } finally {
    backfilling = false;
  }
}

/** Load the saved index and keep it filling in the background (a minute after start-up, then every 6 hours). */
export function startCbbIndex(dataDir?: string): void {
  indexFile = dataDir ? path.join(dataDir, 'college-baseball-players.json') : undefined;
  loadIndex();
  const run = () => void backfill().catch((err) => console.warn('College baseball index:', (err as Error).message));
  setTimeout(run, 60_000).unref?.();
  setInterval(run, 6 * HOUR).unref?.();
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ');

/** Name search over the box-score index: every word typed must start a word of the name. Latest players first. */
export async function searchCbb(q: string, limit = 25): Promise<PlayerSummary[]> {
  const terms = fold(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits: [string, Known][] = [];
  for (const [id, k] of known) {
    const words = fold(k.n).split(/\s+/);
    if (terms.every((t) => words.some((w) => w.startsWith(t)))) hits.push([id, k]);
  }
  return hits
    .sort((a, b) => b[1].d.localeCompare(a[1].d))
    .slice(0, limit)
    .map(([id, k]) => asSummary(id, k));
}

// ---------------------------------------------------------------- game log (from box scores)

interface Line {
  labels: string[];
  values: string[];
}
/** One finished game, cut down to what the game logs need: each athlete's batting / pitching line. */
interface Box {
  batting: Map<string, Line>;
  pitching: Map<string, Line>;
}

const boxes = new TtlCache(4000);

function toBox(summary: Json): Box {
  rememberCbbTeams(summary);
  const box: Box = { batting: new Map(), pitching: new Map() };
  for (const team of summary?.boxscore?.players ?? []) {
    for (const cat of team.statistics ?? []) {
      const labels: string[] = cat.labels ?? [];
      const kind = String(cat.type ?? cat.name ?? '').toLowerCase().includes('pitch') || labels.includes('IP') ? 'pitching' : 'batting';
      for (const a of cat.athletes ?? []) {
        if (a.athlete?.id == null || !a.stats?.length) continue;
        box[kind].set(String(a.athlete.id), { labels, values: a.stats.map(String) });
      }
    }
  }
  return box;
}

function gameBox(eventId: string): Promise<Box | null> {
  const url = `${BASE}/summary?event=${encodeURIComponent(eventId)}`;
  // Finished games don't change: keep them a week.
  return boxes.get(url, 7 * DAY, async () => toBox(await getJson(url))).catch(() => null);
}

/** A team's season schedule: this season's, or last season's when this one has no finished games yet. */
async function teamSeason(teamId: string): Promise<{ year?: number; events: Json[] }> {
  const url = `${BASE}/teams/${encodeURIComponent(teamId)}/schedule`;
  const now = await cached(url, 30 * MINUTE).catch(() => null);
  const done = (d: Json) => (d?.events ?? []).filter((e: Json) => e.competitions?.[0]?.status?.type?.state === 'post');
  if (done(now).length) return { year: Number(now?.requestedSeason?.year) || undefined, events: done(now) };
  const year = Number(now?.requestedSeason?.year ?? now?.season?.year) || new Date().getFullYear();
  const prev = await cached(`${url}?season=${year - 1}`, 6 * HOUR).catch(() => null);
  return { year: year - 1, events: done(prev) };
}

const BAT = ['AB', 'R', 'H', 'RBI', 'HR', 'BB', 'K', 'AVG'];
const PITCH = ['IP', 'H', 'R', 'ER', 'BB', 'K', 'HR', 'ERA'];
const NAMES: Record<string, string> = {
  AB: 'At Bats',
  R: 'Runs',
  H: 'Hits',
  RBI: 'Runs Batted In',
  HR: 'Home Runs',
  BB: 'Walks',
  K: 'Strikeouts',
  AVG: 'Batting Average',
  OBP: 'On-Base Percentage',
  SLG: 'Slugging Percentage',
  IP: 'Innings Pitched',
  ER: 'Earned Runs',
  ERA: 'Earned Run Average',
  WHIP: 'Walks + Hits per Inning',
  GP: 'Games Played',
};

const pick = (line: Line, labels: string[]) => labels.map((l) => line.values[line.labels.indexOf(l)] ?? '—');

interface Built {
  kind: 'batting' | 'pitching';
  year?: number;
  log: GameLog;
  /** The player's lines, oldest first, with all box columns (for season totals). */
  lines: Line[];
}

const built = new TtlCache(500);

async function build(id: string, teamId: string): Promise<Built> {
  return built.get(`${teamId}:${id}`, 15 * MINUTE, async () => {
    const { year, events } = await teamSeason(teamId);
    const games = await mapLimit(events, 4, async (ev: Json) => ({ ev, box: await gameBox(String(ev.id)) }));
    const bats = games.filter((g) => g.box?.batting.has(id)).length;
    const pitches = games.filter((g) => g.box?.pitching.has(id)).length;
    const kind: Built['kind'] = pitches > 0 && pitches >= bats ? 'pitching' : 'batting';
    const labels = kind === 'pitching' ? PITCH : BAT;
    const entries: GameLogEntry[] = [];
    const lines: Line[] = [];
    for (const { ev, box } of games) {
      const line = box?.[kind].get(id);
      if (!line) continue;
      lines.push(line);
      const comp = ev.competitions?.[0] ?? {};
      const me = (comp.competitors ?? []).find((c: Json) => String(c.team?.id ?? c.id) === teamId);
      const opp = (comp.competitors ?? []).find((c: Json) => c !== me);
      const score = (c: Json) => c?.score?.displayValue ?? c?.score?.value ?? c?.score;
      entries.push({
        eventId: String(ev.id),
        date: ev.date,
        atVs: me?.homeAway === 'away' ? '@' : 'vs',
        result: me?.winner === true ? 'W' : opp?.winner === true ? 'L' : undefined,
        score: me && opp && score(me) != null ? `${score(me)}-${score(opp)}` : undefined,
        opponent: toTeam(opp?.team),
        values: pick(line, labels),
      });
    }
    entries.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
    return {
      kind,
      year,
      lines,
      log: {
        season: year ? `${year} ${kind === 'pitching' ? 'Pitching' : 'Batting'}` : undefined,
        labels,
        names: labels,
        displayNames: labels.map((l) => NAMES[l] ?? l),
        games: entries,
      },
    };
  });
}

/** The player's team: the one given, else the one of their latest box score. */
async function teamFor(id: string, teamId?: string): Promise<TeamRef | undefined> {
  if (teamId) return { id: teamId, name: '' };
  return known.get(id)?.t;
}
async function teamOf(id: string, teamId?: string): Promise<string | undefined> {
  return (await teamFor(id, teamId))?.id;
}

export async function cbbGameLog(id: string, teamId?: string): Promise<GameLog> {
  const team = await teamOf(id, teamId);
  if (!team) return { labels: [], names: [], displayNames: [], games: [] };
  return (await build(id, team)).log;
}

// ---------------------------------------------------------------- season line

const num = (v: string | undefined) => (v == null || v === '' || v === '—' || v === '-' ? 0 : Number(v) || 0);
/** "6.2" innings = 6⅔: count outs. */
const outs = (ip: string | undefined) => {
  const [whole, part] = String(ip ?? '0').split('.');
  return (Number(whole) || 0) * 3 + (Number(part) || 0);
};
const ipText = (o: number) => `${Math.floor(o / 3)}.${o % 3}`;

function seasonLine(b: Built): { table: StatTable; highlights: StatHighlight[] } | undefined {
  if (!b.lines.length) return undefined;
  const last = b.lines[b.lines.length - 1];
  const val = (line: Line, l: string) => line.values[line.labels.indexOf(l)];
  const sum = (l: string) => b.lines.reduce((n, line) => n + num(val(line, l)), 0);
  const name = b.year ? `${b.year} Season` : 'Season';
  const hl = (label: string, value: string): StatHighlight => ({ label, name: label, displayName: NAMES[label] ?? label, value });
  if (b.kind === 'batting') {
    // ESPN's boxes carry season-to-date rate stats, so the latest game's are the season's.
    const labels = ['GP', 'AB', 'R', 'H', 'HR', 'RBI', 'BB', 'K', 'AVG', 'OBP', 'SLG'];
    const values = [String(b.lines.length), ...['AB', 'R', 'H', 'HR', 'RBI', 'BB', 'K'].map((l) => String(sum(l))), ...['AVG', 'OBP', 'SLG'].map((l) => val(last, l) ?? '—')];
    const at = (l: string) => values[labels.indexOf(l)];
    return {
      table: { labels, names: labels, displayNames: labels.map((l) => NAMES[l] ?? l), rows: [{ name, values }] },
      highlights: [hl('AVG', at('AVG')), hl('HR', at('HR')), hl('RBI', at('RBI')), hl('OBP', at('OBP'))],
    };
  }
  const o = b.lines.reduce((n, line) => n + outs(val(line, 'IP')), 0);
  const h = sum('H');
  const bb = sum('BB');
  const whip = o ? ((h + bb) / (o / 3)).toFixed(2) : '—';
  const labels = ['GP', 'IP', 'H', 'R', 'ER', 'BB', 'K', 'HR', 'ERA', 'WHIP'];
  const values = [String(b.lines.length), ipText(o), String(h), String(sum('R')), String(sum('ER')), String(bb), String(sum('K')), String(sum('HR')), val(last, 'ERA') ?? '—', whip];
  const at = (l: string) => values[labels.indexOf(l)];
  return {
    table: { labels, names: labels, displayNames: labels.map((l) => NAMES[l] ?? l), rows: [{ name, values }] },
    highlights: [hl('ERA', at('ERA')), hl('K', at('K')), hl('IP', at('IP')), hl('WHIP', at('WHIP'))],
  };
}

/** Fill in what ESPN leaves out of a college baseball player: team, position, number and the season line. */
export async function enrichCbbPlayer(detail: PlayerDetail): Promise<PlayerDetail> {
  const seen = cbbKnown(detail.id);
  const team = detail.team?.id ? detail.team : seen?.team;
  const out: PlayerDetail = {
    ...detail,
    team,
    position: detail.position && detail.position !== 'UN' ? detail.position : seen?.position,
    jersey: detail.jersey ?? seen?.jersey,
  };
  if (!team?.id) return out;
  const b = await build(detail.id, team.id).catch(() => null);
  const line = b ? seasonLine(b) : undefined;
  if (!line) return out;
  return {
    ...out,
    stats: out.stats?.rows?.length ? out.stats : line.table,
    highlights: out.highlights.length ? out.highlights : line.highlights,
    highlightsTitle: out.highlightsTitle ?? line.table.rows[0].name,
  };
}

/** A team's roster from box scores: everyone whose latest game was for this team (ESPN's lists every past player). */
export function cbbRoster(team: TeamRef): Roster | undefined {
  const pitchers: PlayerSummary[] = [];
  const others: PlayerSummary[] = [];
  for (const [id, k] of known) {
    if (k.t.id !== team.id) continue;
    (k.p === 'P' ? pitchers : others).push(asSummary(id, { ...k, t: { ...k.t, ...team } }));
  }
  if (!pitchers.length && !others.length) return undefined;
  const byName = (a: PlayerSummary, b: PlayerSummary) => a.name.localeCompare(b.name);
  return {
    team,
    groups: [
      { name: 'Pitchers', players: pitchers.sort(byName) },
      { name: 'Position Players', players: others.sort(byName) },
    ].filter((g) => g.players.length),
  };
}
