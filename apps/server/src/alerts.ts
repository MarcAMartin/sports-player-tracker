import path from 'node:path';
import {
  DEFAULT_NOTIFICATION_PREFS,
  fantasyPoints,
  liveLine,
  playerKey,
  sortLiveRows,
  toLiveRow,
  type LiveRow,
  activeFollowedGames,
  type FollowedGame,
  type FollowedTeam,
  type NotificationType,
  type PlayerSummary,
  type TodayStatLine,
} from '@player-radar/shared';
import type { PushMessage, PushSender } from './apns';
import type { LiveActivityStore } from './live-activity';
import type { WebPushSender } from './webpush';
import { athleteLines, cached, getPlayer, injuryNotes, sameAthlete, scoreboardDates, SITE, type InjuryNote } from './espn';

export { injuryNotes, sameAthlete } from './espn';
import type { PushDevice, Storage } from './storage';
import { JsonFile } from './store';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

// ---------------------------------------------------------------- game snapshots

export interface TeamSnap {
  id: string;
  abbr: string;
  score: number;
  homeAway: 'home' | 'away';
}

export interface GameSnap {
  key: string;
  sport: string;
  league: string;
  eventId: string;
  state: 'pre' | 'in' | 'post';
  date: string;
  period: number;
  /** Regulation periods (4 quarters, 2 halves, 3 periods, 9 innings…). */
  regulation: number;
  /** Seconds left in the period (elapsed seconds for soccer). */
  clock: number;
  detail: string;
  broadcast?: string;
  teams: TeamSnap[];
  lastPlay?: { id: string; text: string; yards: number; type: string };
}

const REGULATION: Record<string, number> = { football: 4, basketball: 4, hockey: 3, baseball: 9, soccer: 2 };

export function toSnap(sport: string, league: string, ev: Json): GameSnap {
  const comp = ev.competitions?.[0] ?? {};
  const st = ev.status ?? {};
  const state: GameSnap['state'] = st.type?.state === 'in' ? 'in' : st.type?.state === 'post' ? 'post' : 'pre';
  const lp = comp.situation?.lastPlay;
  return {
    key: `${league}:${ev.id}`,
    sport,
    league,
    eventId: String(ev.id),
    state,
    date: ev.date,
    period: Number(st.period) || 0,
    regulation: Number(comp.format?.regulation?.periods) || (league === 'mens-college-basketball' ? 2 : (REGULATION[sport] ?? 4)),
    clock: Number(st.clock) || 0,
    detail: st.type?.shortDetail ?? st.type?.detail ?? '',
    broadcast: (comp.broadcasts ?? []).flatMap((b: Json) => b.names ?? []).join(', ') || undefined,
    teams: (comp.competitors ?? [])
      .map((c: Json) => ({
        id: String(c.team?.id ?? c.id),
        abbr: c.team?.abbreviation ?? c.team?.shortDisplayName ?? '',
        score: Number(c.score?.value ?? c.score) || 0,
        homeAway: c.homeAway === 'home' ? 'home' : 'away',
      }))
      .sort((a: TeamSnap, b: TeamSnap) => (a.homeAway === b.homeAway ? 0 : a.homeAway === 'away' ? -1 : 1)),
    lastPlay: lp?.id ? { id: String(lp.id), text: String(lp.text ?? ''), yards: Number(lp.statYardage) || 0, type: String(lp.type?.text ?? '') } : undefined,
  };
}

/** "TEX 17, UGA 27" (away first). */
export const scoreLine = (g: GameSnap) => g.teams.map((t) => `${t.abbr} ${t.score}`).join(', ');
const matchup = (g: GameSnap) => g.teams.map((t) => t.abbr).join(' @ ');
const margin = (g: GameSnap) => (g.teams.length === 2 ? Math.abs(g.teams[0].score - g.teams[1].score) : Infinity);
const leader = (g: GameSnap) => (g.teams.length !== 2 || g.teams[0].score === g.teams[1].score ? null : g.teams[0].score > g.teams[1].score ? g.teams[0] : g.teams[1]);

/** Late in the game: the last few minutes of regulation (or the 8th inning on, or the 75th minute on). */
export function isLate(g: GameSnap): boolean {
  if (g.state !== 'in') return false;
  if (g.period > g.regulation) return true;
  if (g.period < g.regulation - (g.sport === 'baseball' ? 1 : 0)) return false;
  switch (g.sport) {
    case 'football':
    case 'hockey':
      return g.clock <= 300;
    case 'basketball':
      return g.clock <= 180;
    case 'baseball':
      return true;
    case 'soccer':
      return g.clock >= 75 * 60;
    default:
      return false;
  }
}

const CLOSE: Record<string, number> = { football: 8, basketball: 5, hockey: 1, baseball: 2, soccer: 1 };

export interface Alert {
  /** Unique within the game, e.g. "close" or "score:4432:passing TD:2". */
  key: string;
  type: NotificationType;
  title: string;
  body: string;
  collapse?: boolean;
}

/** Game-level alerts from one snapshot to the next (`prev` is undefined the first time we see a game). */
export function gameAlerts(prev: GameSnap | undefined, cur: GameSnap, players: PlayerSummary[], now = Date.now()): Alert[] {
  const out: Alert[] = [];
  const who = players.length === 1 ? players[0].name : `${players[0]?.name ?? 'Your players'} & ${players.length - 1} more`;
  const start = Date.parse(cur.date);

  if (cur.state === 'pre' && start - now <= 15 * 60_000 && start - now > -5 * 60_000) {
    const time = new Date(start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
    out.push({
      key: 'start',
      type: 'gameStart',
      title: `${who} plays soon`,
      body: `${matchup(cur)} starts at ${time} ET${cur.broadcast ? ` on ${cur.broadcast}` : ''}`,
    });
  }

  if (cur.state === 'in') {
    const close = margin(cur) <= (CLOSE[cur.sport] ?? 3);
    if (isLate(cur) && close && cur.period <= cur.regulation) {
      out.push({ key: 'close', type: 'closeGame', title: `Close game: ${matchup(cur)}`, body: `${scoreLine(cur)} · ${cur.detail} · ${who}`, collapse: true });
    }
    if (prev && prev.period <= prev.regulation && cur.period > cur.regulation) {
      const what = cur.sport === 'baseball' ? 'Extra innings' : cur.sport === 'soccer' ? 'Extra time' : 'Overtime';
      out.push({ key: 'ot', type: 'closeGame', title: `${what}: ${matchup(cur)}`, body: `${scoreLine(cur)} · ${who}` });
    }
    // A late score that ties it or changes who leads.
    if (prev && prev.state === 'in' && isLate(cur) && scoreLine(prev) !== scoreLine(cur)) {
      const before = leader(prev);
      const after = leader(cur);
      if (!after && before) {
        out.push({ key: `tie:${scoreLine(cur)}`, type: 'bigPlay', title: `Tied up: ${matchup(cur)}`, body: `${scoreLine(cur)} · ${cur.detail}` });
      } else if (after && after.id !== before?.id) {
        out.push({ key: `lead:${scoreLine(cur)}`, type: 'bigPlay', title: `${after.abbr} takes the lead!`, body: `${scoreLine(cur)} · ${cur.detail}` });
      }
    }
    // Football: a 40+ yard play.
    const lp = cur.lastPlay;
    if (prev && cur.sport === 'football' && lp && lp.id !== prev.lastPlay?.id && lp.yards >= 40 && !/penalty/i.test(lp.type)) {
      out.push({ key: `play:${lp.id}`, type: 'bigPlay', title: `${lp.yards}-yard play: ${matchup(cur)}`, body: `${lp.text.slice(0, 140)} · ${scoreLine(cur)}` });
    }
  }

  if (prev && prev.state === 'in' && cur.state === 'post') {
    const w = leader(cur);
    out.push({ key: 'final', type: 'final', title: `Final: ${scoreLine(cur)}`, body: w ? `${w.abbr} wins${cur.detail && cur.detail !== 'Final' ? ` (${cur.detail})` : ''}` : 'Final' });
  }
  return out;
}

/**
 * A followed team's game just started (bell on the team page). Seen live for the first time counts too,
 * if it started in the last 10 minutes, so a restart right at tip-off still sends it.
 */
export function teamStartAlert(prev: GameSnap | undefined, cur: GameSnap, teams: FollowedTeam[], now = Date.now()): Alert | undefined {
  if (cur.state !== 'in' || !teams.length) return undefined;
  if (prev ? prev.state !== 'pre' : now - Date.parse(cur.date) > 10 * 60_000) return undefined;
  const mine = teams.map((t) => cur.teams.find((x) => x.id === t.id)?.abbr ?? t.abbreviation ?? t.name);
  const opp = cur.teams.find((x) => !teams.some((t) => t.id === x.id));
  return {
    key: 'teamstart',
    type: 'gameStart',
    title: `${mine.join(' & ')} game is on`,
    body: `${matchup(cur)} just started${cur.broadcast ? ` on ${cur.broadcast}` : ''}${opp && mine.length === 1 ? ` · ${mine[0]} vs ${opp.abbr}` : ''}`,
  };
}

/**
 * A single followed game just started (bell on the match preview). Same timing as teamStartAlert and the
 * same key, so a device that follows both the game and one of its teams gets one alert.
 */
export function gameFollowAlert(prev: GameSnap | undefined, cur: GameSnap, now = Date.now()): Alert | undefined {
  if (cur.state !== 'in') return undefined;
  if (prev ? prev.state !== 'pre' : now - Date.parse(cur.date) > 10 * 60_000) return undefined;
  return {
    key: 'teamstart',
    type: 'gameStart',
    title: `${matchup(cur)} is on`,
    body: `The game you follow just started${cur.broadcast ? ` on ${cur.broadcast}` : ''}`,
  };
}

// ---------------------------------------------------------------- injuries

/**
 * In-game injury alerts for one watcher of a football game. Only notes from the last 15 minutes,
 * so a restart or a newly registered phone never gets the whole game's injuries at once.
 */
export function injuryAlerts(notes: InjuryNote[], g: GameSnap, players: PlayerSummary[], now = Date.now()): Alert[] {
  if (g.sport !== 'football' || g.state !== 'in') return [];
  return notes
    .filter((n) => n.at && now - n.at <= 15 * 60_000 && n.at - now < 60_000)
    .map((n) => {
      // Only two teams are on the field, so the abbreviated name is enough to spot a tracked player.
      const mine = players.find((p) => sameAthlete(n.name, p));
      const who = mine ? mine.name : `${n.name} (${n.team})`;
      return {
        key: `inj:${n.playId}:${n.team}-${n.name}:${n.returned ? 'back' : 'hurt'}`,
        type: 'injury' as const,
        title: n.returned ? `Back in: ${who}` : mine ? `${mine.name} is hurt` : `Injury: ${who}`,
        body: n.returned
          ? `${who} has returned · ${matchup(g)} · ${scoreLine(g)}`
          : `${who} was injured on a play${n.when ? ` (${n.when})` : ''} · ${matchup(g)} · ${scoreLine(g)}`,
      };
    });
}

// ---------------------------------------------------------------- player stats

export type StatMap = Record<string, number>;

/** "passing:TD" → 2, ":PTS" → 31 … (category lower-cased, '' when there's one category). */
export function statMap(lines: TodayStatLine[]): StatMap {
  const m: StatMap = {};
  for (const l of lines) {
    const cat = (l.category ?? '').toLowerCase();
    l.labels.forEach((label, i) => {
      const n = Number(l.values[i]);
      if (!Number.isNaN(n)) m[`${cat}:${label}`] = n;
    });
  }
  return m;
}

const get = (m: StatMap, label: string, cat?: string) => {
  if (cat) return Object.entries(m).find(([k]) => k.startsWith(cat) && k.endsWith(`:${label}`))?.[1] ?? 0;
  return Object.entries(m).find(([k]) => k.endsWith(`:${label}`))?.[1] ?? 0;
};

interface ScoreStat {
  id: string;
  /** "rushing touchdown" */
  what: string;
  /** Title word: "Touchdown", "Goal", "Home run" */
  headline: string;
  value: (m: StatMap) => number;
}

const SCORING: Record<string, ScoreStat[]> = {
  football: [
    { id: 'passTD', what: 'passing touchdown', headline: 'Touchdown pass', value: (m) => get(m, 'TD', 'passing') },
    { id: 'rushTD', what: 'rushing touchdown', headline: 'Touchdown', value: (m) => get(m, 'TD', 'rushing') },
    { id: 'recTD', what: 'receiving touchdown', headline: 'Touchdown', value: (m) => get(m, 'TD', 'receiving') },
    { id: 'retTD', what: 'return touchdown', headline: 'Touchdown', value: (m) => get(m, 'TD', 'kickreturns') + get(m, 'TD', 'puntreturns') + get(m, 'TD', 'interceptions') },
  ],
  hockey: [{ id: 'G', what: 'goal', headline: 'Goal', value: (m) => get(m, 'G') }],
  soccer: [{ id: 'G', what: 'goal', headline: 'Goal', value: (m) => get(m, 'G') || get(m, 'TG') }],
  baseball: [{ id: 'HR', what: 'home run', headline: 'Home run', value: (m) => get(m, 'HR', 'batting') }],
};

interface Milestone {
  id: string;
  text: string;
  hit: (m: StatMap) => boolean;
}

const tens = (m: StatMap) => ['PTS', 'REB', 'AST', 'STL', 'BLK'].filter((l) => get(m, l) >= 10).length;
const steps = (id: string, label: string, noun: string, values: number[], cat?: string): Milestone[] =>
  values.map((v) => ({ id: `${id}${v}`, text: `${v} ${noun}`, hit: (m) => get(m, label, cat) >= v }));

const MILESTONES: Record<string, Milestone[]> = {
  basketball: [
    ...steps('pts', 'PTS', 'points', [25, 30, 40, 50]),
    ...steps('reb', 'REB', 'rebounds', [15, 20]),
    ...steps('ast', 'AST', 'assists', [10, 15]),
    { id: 'dd', text: 'a double-double', hit: (m) => tens(m) >= 2 },
    { id: 'td', text: 'a triple-double', hit: (m) => tens(m) >= 3 },
  ],
  football: [
    ...steps('pyd', 'YDS', 'passing yards', [300, 400], 'passing'),
    ...steps('ryd', 'YDS', 'rushing yards', [100, 150, 200], 'rushing'),
    ...steps('reyd', 'YDS', 'receiving yards', [100, 150, 200], 'receiving'),
    { id: 'td3', text: '3 touchdowns', hit: (m) => get(m, 'TD', 'passing') + get(m, 'TD', 'rushing') + get(m, 'TD', 'receiving') >= 3 },
  ],
  hockey: [
    { id: 'hat', text: 'a hat trick', hit: (m) => get(m, 'G') >= 3 },
    { id: 'pts3', text: '3 points', hit: (m) => get(m, 'G') + get(m, 'A') >= 3 },
  ],
  soccer: [
    { id: 'brace', text: 'two goals', hit: (m) => (get(m, 'G') || get(m, 'TG')) >= 2 },
    { id: 'hat', text: 'a hat trick', hit: (m) => (get(m, 'G') || get(m, 'TG')) >= 3 },
  ],
  baseball: [
    ...steps('h', 'H', 'hits', [3, 4], 'batting'),
    ...steps('hr', 'HR', 'home runs', [2, 3], 'batting'),
    ...steps('rbi', 'RBI', 'RBIs', [4, 6], 'batting'),
    ...steps('k', 'K', 'strikeouts', [10, 13], 'pitching'),
  ],
};

/** "16/29 C/ATT · 163 YDS · 1 TD" from a player's lines (first category). */
export function shortLine(lines: TodayStatLine[]): string {
  const l = lines[0];
  if (!l) return '';
  return liveLine(l.labels, l.values, 4)
    .map((s) => `${s.value} ${s.label}`)
    .join(' · ');
}

/** Player-level alerts between two stat snapshots of the same game. */
export function playerAlerts(player: PlayerSummary, g: GameSnap, prev: StatMap | undefined, cur: StatMap, lines: TodayStatLine[]): Alert[] {
  if (!prev) return [];
  const out: Alert[] = [];
  const pid = player.id;
  for (const s of SCORING[g.sport] ?? []) {
    const before = s.value(prev);
    const now = s.value(cur);
    for (let n = before + 1; n <= now; n++) {
      out.push({
        key: `score:${pid}:${s.id}:${n}`,
        type: 'playerScore',
        title: `${s.headline}, ${player.name}!`,
        body: `${n > 1 ? `${ordinal(n)} ${s.what} of the game` : capital(s.what)} · ${scoreLine(g)} · ${g.detail}`,
      });
    }
  }
  for (const m of MILESTONES[g.sport] ?? []) {
    if (m.hit(cur) && !m.hit(prev)) {
      out.push({ key: `ms:${pid}:${m.id}`, type: 'milestone', title: `${player.name}: ${m.text}`, body: `${shortLine(lines)} · ${scoreLine(g)} · ${g.detail}` });
    }
  }
  return out;
}

/** The final-score alert, with the tracked player's line (and fantasy points for football). */
export function finalBody(g: GameSnap, player: PlayerSummary | undefined, lines: TodayStatLine[] | undefined): string {
  const w = leader(g);
  const result = w ? `${w.abbr} wins` : 'Final';
  if (!player || !lines?.length) return result;
  const fp = g.sport === 'football' ? fantasyPoints(lines) : undefined;
  return `${player.name}: ${shortLine(lines)}${fp ? ` · ${fp.ppr.toFixed(1)} PPR` : ''}`;
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

// ---------------------------------------------------------------- the worker

interface Watcher {
  device: PushDevice;
  players: PlayerSummary[];
  teams: FollowedTeam[];
  games: FollowedGame[];
}

export interface AlertWorker {
  tick(): Promise<void>;
  stop(): void;
}

/**
 * Every `intervalMs`, looks at today's games for every registered device's players and pushes
 * what changed. Diff-based alerts (scores, plays, milestones) need two looks at a game, so a
 * restart never replays old events; sent alerts are remembered on disk for three days.
 */
export function startAlertWorker({
  storage,
  sender,
  dataDir,
  live,
  web,
  intervalMs = 30_000,
  log = console.log,
}: {
  storage: Storage;
  sender: PushSender;
  dataDir: string;
  /** Drives each phone's "Your players live" Live Activity from the same game scan. */
  live?: LiveActivityStore;
  /** Sends to browsers registered for website push (platform 'web'). */
  web?: WebPushSender;
  intervalMs?: number;
  log?: (msg: string) => void;
}): AlertWorker {
  const games = new Map<string, { snap: GameSnap; seen: number }>();
  const stats = new Map<string, StatMap>();
  const teams = new Map<string, { teamId?: string; at: number }>();
  /** When each game went final, so the Live Activity keeps showing it for a while. */
  const endedAt = new Map<string, number>();
  const sent = new JsonFile<Record<string, number>>(path.join(dataDir, 'push-sent.json'), () => ({}));
  let running = false;

  async function teamOf(p: PlayerSummary): Promise<string | undefined> {
    const k = playerKey(p);
    const hit = teams.get(k);
    if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.teamId;
    const detail = await getPlayer(p.sport, p.league, p.id).catch(() => null);
    const teamId = detail?.team?.id ?? p.team?.id;
    teams.set(k, { teamId, at: Date.now() });
    return teamId;
  }

  async function deliver(w: Watcher, g: GameSnap, a: Alert) {
    const prefs = { ...DEFAULT_NOTIFICATION_PREFS, ...w.device.prefs };
    if (!prefs[a.type]) return;
    const book = await sent.read();
    const id = `${w.device.token}|${g.key}|${a.key}`;
    if (book[id]) return;
    book[id] = Date.now();
    await sent.write(book);
    // Another server process on the same database (a dev copy, a restart overlap) may have sent it.
    if (storage.push.claim && !(await storage.push.claim(id).catch(() => true))) return;
    const msg: PushMessage = {
      title: a.title,
      body: a.body,
      threadId: g.key,
      collapseId: a.collapse ? `${g.key}:${a.key}` : undefined,
      data: { type: a.type, path: `/game/${g.sport}/${g.league}/${g.eventId}` },
    };
    const d = w.device;
    const isWeb = d.platform === 'web';
    if (isWeb && (!web || !d.sub)) return;
    const res = isWeb ? await web!.send(d.sub!, msg) : await sender.send(d.env === 'sandbox' ? 'sandbox' : 'production', d.token, msg);
    if (res.gone) {
      log(`push: forgetting dead ${isWeb ? 'browser' : 'token'} ${d.token.slice(0, 12)}… (${res.reason})`);
      await storage.push.remove(d.token);
    } else if (!res.ok) {
      log(`push: ${isWeb ? 'web push' : 'APNs'} ${res.status} ${res.reason ?? ''} for ${d.token.slice(0, 12)}…`);
    }
  }

  async function tick() {
    if (running) return;
    running = true;
    try {
      const devices = await storage.push.list();
      if (!devices.length) return;
      const watchers: Watcher[] = await Promise.all(
        devices.map(async (device) => ({
          device,
          players: device.userId ? await storage.watchlists.list(device.userId).catch(() => []) : device.players,
          teams: device.teams ?? [],
          games: activeFollowedGames(device.games ?? []),
        })),
      );

      // league → teamId → (players, watchers)
      const byLeague = new Map<
        string,
        {
          sport: string;
          teams: Map<string, { players: Map<string, PlayerSummary>; watchers: Map<Watcher, PlayerSummary[]>; fans: Map<Watcher, FollowedTeam> }>;
          /** eventId → watchers following that one game (bell on the match preview). */
          games: Map<string, Set<Watcher>>;
        }
      >();
      const leagueSlot = (sport: string, league: string) => {
        const L = byLeague.get(league) ?? { sport, teams: new Map(), games: new Map() };
        byLeague.set(league, L);
        return L;
      };
      const teamSlot = (sport: string, league: string, teamId: string) => {
        const L = leagueSlot(sport, league);
        const T = L.teams.get(teamId) ?? { players: new Map(), watchers: new Map(), fans: new Map() };
        L.teams.set(teamId, T);
        return T;
      };
      for (const w of watchers) {
        for (const p of w.players) {
          const teamId = await teamOf(p);
          if (!teamId) continue;
          const T = teamSlot(p.sport, p.league, teamId);
          T.players.set(playerKey(p), p);
          T.watchers.set(w, [...(T.watchers.get(w) ?? []), p]);
        }
        for (const t of w.teams) teamSlot(t.sport, t.league, t.id).fans.set(w, t);
        for (const g of w.games) {
          const G = leagueSlot(g.sport, g.league).games;
          G.set(g.eventId, (G.get(g.eventId) ?? new Set()).add(w));
        }
      }

      const now = Date.now();
      const liveRows = new Map<Watcher, LiveRow[]>();
      for (const [league, L] of byLeague) {
        const dates = scoreboardDates(new Date(now - 12 * 3600_000), new Date(now + 3600_000));
        const boards = await Promise.all(
          dates.map((d) => cached(`${SITE}/${encodeURIComponent(L.sport)}/${encodeURIComponent(league)}/scoreboard?dates=${d}`, 30_000).catch(() => null)),
        );
        const events = new Map<string, Json>();
        for (const b of boards) for (const e of b?.events ?? []) events.set(String(e.id), e);

        for (const ev of events.values()) {
          const cur = toSnap(L.sport, league, ev);
          const inGame = cur.teams.map((t) => L.teams.get(t.id)).filter((t): t is NonNullable<typeof t> => !!t);
          const gameFans = L.games.get(cur.eventId);
          if (!inGame.length && !gameFans) continue;
          const prev = games.get(cur.key)?.snap;
          games.set(cur.key, { snap: cur, seen: now });
          if (prev?.state === 'in' && cur.state === 'post') endedAt.set(cur.key, now);

          // Who's watching this game, and for which of their players.
          const viewers = new Map<Watcher, PlayerSummary[]>();
          for (const t of inGame) for (const [w, ps] of t.watchers) viewers.set(w, [...(viewers.get(w) ?? []), ...ps]);

          // Box-score lines for the tracked players while (or just after) they play.
          const lines = new Map<string, TodayStatLine[]>();
          let injuries: InjuryNote[] = [];
          if (cur.state !== 'pre') {
            const summary = await cached(
              `${SITE}/${encodeURIComponent(L.sport)}/${encodeURIComponent(league)}/summary?event=${encodeURIComponent(cur.eventId)}`,
              cur.state === 'in' ? 15_000 : 10 * 60_000,
            ).catch(() => null);
            if (summary) for (const t of inGame) for (const p of t.players.values()) lines.set(playerKey(p), athleteLines(summary, p.id).stats);
            if (summary && cur.sport === 'football' && cur.state === 'in') injuries = injuryNotes(summary);
          }

          const playerLevel = new Map<string, Alert[]>();
          for (const t of inGame) {
            for (const p of t.players.values()) {
              const k = playerKey(p);
              const l = lines.get(k);
              if (!l) continue;
              const sk = `${cur.key}|${k}`;
              const m = statMap(l);
              playerLevel.set(k, playerAlerts(p, cur, stats.get(sk), m, l));
              stats.set(sk, m);
            }
          }

          // Followed teams (bell on the team page): one alert when their game starts.
          const fans = new Map<Watcher, FollowedTeam[]>();
          for (const t of inGame) for (const [w, ft] of t.fans) fans.set(w, [...(fans.get(w) ?? []), ft]);
          for (const [w, fts] of fans) {
            const a = teamStartAlert(prev, cur, fts, now);
            if (a) await deliver(w, cur, a);
          }
          // Followed single games (bell on the match preview): one alert when it starts.
          for (const w of gameFans ?? []) {
            const a = gameFollowAlert(prev, cur, now);
            if (a) await deliver(w, cur, a);
          }

          for (const [w, ps] of viewers) {
            const game = gameAlerts(prev, cur, ps, now).map((a) =>
              a.type === 'final' ? { ...a, body: finalBody(cur, ps[0], lines.get(playerKey(ps[0]))) } : a,
            );
            const mine = ps.flatMap((p) => playerLevel.get(playerKey(p)) ?? []);
            for (const a of [...game, ...mine, ...injuryAlerts(injuries, cur, ps, now)]) await deliver(w, cur, a);

            // Live Activity rows: live games, and finals for 20 minutes after they end.
            const ended = endedAt.get(cur.key);
            if (live && w.device.platform !== 'web' && (cur.state === 'in' || (cur.state === 'post' && ended && now - ended < 20 * 60_000))) {
              const rows = liveRows.get(w) ?? [];
              for (const p of ps) {
                rows.push(
                  toLiveRow({
                    player: p,
                    eventId: cur.eventId,
                    state: cur.state,
                    statusText: cur.detail,
                    date: cur.date,
                    competitors: cur.teams.map((t) => ({ id: t.id, abbreviation: t.abbr, score: String(t.score), homeAway: t.homeAway })),
                    teamId: await teamOf(p),
                    stats: lines.get(playerKey(p)) ?? [],
                  }),
                );
              }
              liveRows.set(w, rows);
            }
          }
        }
      }

      if (live) {
        for (const w of watchers) {
          const d = w.device;
          if (d.platform === 'web' || d.env === 'web') continue;
          await live.sync(sender, { ...d, env: d.env },  sortLiveRows(liveRows.get(w) ?? []), now).catch((err) => log(`live activity: ${(err as Error).message}`));
        }
      }
      for (const [k, t] of endedAt) if (now - t > 24 * 3600_000) endedAt.delete(k);

      // Forget games not seen for a day and alerts older than three days.
      for (const [k, v] of games) if (now - v.seen > 24 * 3600_000) games.delete(k);
      for (const k of stats.keys()) if (!games.has(k.split('|')[0])) stats.delete(k);
      const book = await sent.read();
      const fresh = Object.fromEntries(Object.entries(book).filter(([, t]) => now - t < 3 * 24 * 3600_000));
      if (Object.keys(fresh).length !== Object.keys(book).length) await sent.write(fresh);
      await storage.push.pruneClaims?.(3 * 24 * 3600_000).catch(() => {});
    } catch (err) {
      log(`push: alert check failed: ${(err as Error).message}`);
    } finally {
      running = false;
    }
  }

  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref();
  void tick();
  return { tick, stop: () => clearInterval(timer) };
}
