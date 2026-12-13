import { touchActivity } from './activity';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { DEFAULT_NOTIFICATION_PREFS, LEAGUES, NOTIFICATION_TYPES, MAX_FOLLOWED_GAMES, MAX_FOLLOWED_TEAMS, activeFollowedGames, findLeague, type FeedCard, type FollowedGame, type FollowedTeam, type PlayerSummary, type ScheduleGame, type TimelineEvent, type TodayGame } from '@player-radar/shared';
import { createLiveActivityStore, type LiveActivityStore } from './live-activity';
import { createAuth, reviewAccountFromEnv, type ReviewAccount } from './auth';
import { HttpError } from './errors';
import { UpstreamError, getBoxScore, getCareer, getGameLog, getPlayer, getRoster, getGameLines, getGamesInWindow, getGameDays, getLeaders, withLeaders, getInjuries, getScoreboard, getTeams, getTeamSchedule, getUpcomingGames, searchPlayers } from './espn';
import { createMailer, type Mailer } from './mailer';
import { getInsight } from './insight';
import { getTeamTrending, getTrending } from './trending';
import { getBrackets, getLeagueMonth, getStandings } from './league';
import { createFileStorage, type Storage } from './storage';
import { parseSubscription, webToken } from './webpush';

export interface AppOptions {
  /** Where the JSON files go when no `storage` is given. */
  dataDir: string;
  /** Users, sessions and watchlists. Defaults to JSON files in dataDir; MySQL when DATABASE_URL is set. */
  storage?: Storage;
  corsOrigins?: string[];
  mailer?: Mailer;
  /** Log one line per request (on by default; off in tests). */
  log?: boolean;
  /** The App Review account (fixed code, no email). Defaults to REVIEW_EMAIL / REVIEW_CODE. */
  review?: ReviewAccount;
  /** Live Activity tokens per phone (shared with the alert worker). Defaults to a file in dataDir. */
  liveActivities?: LiveActivityStore;
  /** The VAPID public key browsers subscribe with; website push is off without it. */
  webPushKey?: string;
}

const VERSION = '0.2.0';

function leagueOr404(key: string) {
  const league = findLeague(key);
  if (!league) throw new HttpError(404, `Unknown league "${key}"`);
  return league;
}

/** Run async work over items with bounded concurrency so a big watchlist doesn't hammer ESPN. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

export const MAX_GUEST_PLAYERS = 25;

function isPlayer(p: unknown): p is PlayerSummary {
  const o = p as Partial<PlayerSummary> | null;
  return !!o && typeof o.id === 'string' && typeof o.sport === 'string' && typeof o.league === 'string' && typeof o.name === 'string';
}

/** Followed teams from a push registration: known leagues only, at most MAX_FOLLOWED_TEAMS. */
function teamsFromBody(raw: unknown): FollowedTeam[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new HttpError(400, 'teams must be a list');
  if (raw.length > MAX_FOLLOWED_TEAMS) throw new HttpError(400, `Follow at most ${MAX_FOLLOWED_TEAMS} teams`);
  const str = (v: unknown, max = 120) => (typeof v === 'string' && v.length <= max ? v : undefined);
  return raw.flatMap((t: Record<string, unknown>) => {
    const league = findLeague(str(t?.league) ?? '');
    const id = str(t?.id, 40);
    const name = str(t?.name);
    if (!league || !id || !/^[A-Za-z0-9_-]+$/.test(id) || !name) return [];
    return [{ league: league.key, sport: league.sport, id, name, abbreviation: str(t.abbreviation, 12), logo: str(t.logo, 300), color: str(t.color, 12) }];
  });
}

/** Followed games from a push registration: known leagues only, at most MAX_FOLLOWED_GAMES. */
function gamesFromBody(raw: unknown): FollowedGame[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new HttpError(400, 'games must be a list');
  if (raw.length > MAX_FOLLOWED_GAMES) throw new HttpError(400, `Follow at most ${MAX_FOLLOWED_GAMES} games`);
  const str = (v: unknown, max = 120) => (typeof v === 'string' && v.length <= max ? v : undefined);
  return activeFollowedGames(
    raw.flatMap((g: Record<string, unknown>) => {
      const league = findLeague(str(g?.league) ?? '');
      const eventId = str(g?.eventId, 40);
      const date = str(g?.date, 40);
      if (!league || !eventId || !/^[A-Za-z0-9_-]+$/.test(eventId) || !date || Number.isNaN(Date.parse(date))) return [];
      return [{ league: league.key, sport: league.sport, eventId, name: str(g.name) ?? '', date }];
    }),
  );
}

function playersFromBody(body: unknown): PlayerSummary[] {
  const players = (body as { players?: unknown })?.players;
  if (!Array.isArray(players)) throw new HttpError(400, 'Body must be { players: [...] }');
  if (players.length > MAX_GUEST_PLAYERS) throw new HttpError(400, `Track at most ${MAX_GUEST_PLAYERS} players without an account`);
  if (!players.every(isPlayer)) throw new HttpError(400, 'Each player needs id, sport, league and name');
  return players.map(({ id, sport, league, name, shortName, headshot, position, jersey, team }) => ({
    id, sport, league, name, shortName, headshot, position, jersey, team,
  }));
}

/** Small fixed-window per-IP limiter for the unauthenticated fan-out endpoints. */
function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, _res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip ?? 'unknown';
    let h = hits.get(key);
    if (!h || h.reset < now) {
      if (hits.size > 5000) hits.clear();
      h = { count: 0, reset: now + windowMs };
      hits.set(key, h);
    }
    if (++h.count > max) return next(new HttpError(429, 'Too many requests, try again in a minute'));
    next();
  };
}

/** Latest stats, last game and next game for each player. */
function buildFeed(list: PlayerSummary[]): Promise<FeedCard[]> {
  return mapLimit(list, 8, async (player): Promise<FeedCard> => {
    try {
      const [detail, log] = await Promise.all([
        getPlayer(player.sport, player.league, player.id),
        getGameLog(player.sport, player.league, player.id).catch(() => null),
      ]);
      let game = detail.game;
      let gameLabel = detail.gameLabel;
      // Right after a game ESPN's overview reports "Previous Game"; take the next one from the team schedule.
      if (!/next/i.test(gameLabel ?? '') && detail.team?.id) {
        const [next] = await getUpcomingGames(player.sport, player.league, detail.team.id, 1).catch(() => []);
        if (next) {
          const away = next.competitors.find((c) => c.homeAway === 'away');
          const home = next.competitors.find((c) => c.homeAway === 'home');
          game = {
            id: next.eventId,
            date: next.date,
            name: `${away?.name ?? away?.abbreviation} at ${home?.name ?? home?.abbreviation}`,
            shortName: `${away?.abbreviation} @ ${home?.abbreviation}`,
            state: 'pre',
            competitors: next.competitors,
          };
          gameLabel = 'Next Game';
        }
      }
      return {
        player: { ...player, headshot: detail.headshot ?? player.headshot, team: detail.team ?? player.team },
        injury: detail.injury,
        highlights: detail.highlights,
        game,
        gameLabel,
        lastGame: log?.games[0],
        lastGameLabels: log?.labels,
      };
    } catch (err) {
      return { player, highlights: [], error: (err as Error).message };
    }
  });
}

/** Recent games for every player, newest first. */
async function buildTimeline(list: PlayerSummary[]): Promise<TimelineEvent[]> {
  const perPlayer = await mapLimit(list, 8, async (player): Promise<TimelineEvent[]> => {
    const [detail, log] = await Promise.all([
      getPlayer(player.sport, player.league, player.id).catch(() => null),
      getGameLog(player.sport, player.league, player.id).catch(() => null),
    ]);
    if (!log) return [];
    const who: PlayerSummary = { ...player, headshot: detail?.headshot ?? player.headshot, team: detail?.team ?? player.team };
    return log.games.slice(0, 8).map((g) => ({
      id: `game:${player.league}:${player.id}:${g.eventId}`,
      date: g.date ?? '',
      player: who,
      injury: detail?.injury,
      game: g,
      labels: log.labels,
    }));
  });
  return perPlayer
    .flat()
    .filter((e) => e.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 400);
}

/**
 * The window the Games page asks for: by default the start of today to the end of tomorrow in
 * the viewer's time zone (the browser sends both ends). Anything missing or odd falls back to
 * the last 24 hours and next 48 hours.
 */
export function parseWindow(from: unknown, to: unknown, now = Date.now()): { from: Date; to: Date } {
  const f = typeof from === 'string' ? new Date(from) : null;
  const t = typeof to === 'string' ? new Date(to) : null;
  const ok = f && t && !Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime()) && t > f && t.getTime() - f.getTime() <= 4 * 86_400_000;
  if (ok) return { from: f, to: t };
  return { from: new Date(now - 86_400_000), to: new Date(now + 2 * 86_400_000) };
}

/** Tracked players' games in the window: live first, then finished (newest first), then upcoming (soonest first). */
async function buildToday(list: PlayerSummary[], window: { from: Date; to: Date }): Promise<TodayGame[]> {
  const perPlayer = await mapLimit(list, 8, async (player) => {
    // The player's current team (trades happen), falling back to what was saved.
    const detail = await getPlayer(player.sport, player.league, player.id).catch(() => null);
    const who: PlayerSummary = { ...player, headshot: detail?.headshot ?? player.headshot, team: detail?.team ?? player.team };
    return getGamesInWindow(who, who.team?.id, window.from, window.to).catch(() => []);
  });
  const order = { in: 0, post: 1, pre: 2 } as const;
  return perPlayer
    .flat()
    .sort((a, b) => order[a.state] - order[b.state] || (a.state === 'post' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
}

/** The tracked players' next games, merged: each game once with every tracked player in it, soonest first. */
async function buildSchedule(list: PlayerSummary[], limit = 30): Promise<ScheduleGame[]> {
  const withTeams = await mapLimit(list, 8, async (player) => {
    const detail = await getPlayer(player.sport, player.league, player.id).catch(() => null);
    return { ...player, headshot: detail?.headshot ?? player.headshot, team: detail?.team ?? player.team } as PlayerSummary;
  });
  // One schedule fetch per team, however many tracked players share it.
  const teams = new Map<string, { sport: string; league: string; teamId: string; players: PlayerSummary[] }>();
  for (const p of withTeams) {
    if (!p.team?.id) continue;
    const key = `${p.league}:${p.team.id}`;
    const t = teams.get(key) ?? { sport: p.sport, league: p.league, teamId: p.team.id, players: [] };
    t.players.push(p);
    teams.set(key, t);
  }
  const perTeam = await mapLimit([...teams.values()], 4, async (t) =>
    (await getUpcomingGames(t.sport, t.league, t.teamId, 10).catch(() => [])).map((g) => ({ g, t })),
  );
  const games = new Map<string, ScheduleGame>();
  for (const { g, t } of perTeam.flat()) {
    const key = `${t.league}:${g.eventId}`;
    const existing = games.get(key);
    if (existing) existing.players.push(...t.players.filter((p) => !existing.players.some((x) => x.id === p.id)));
    else games.set(key, { ...g, sport: t.sport, league: t.league, players: [...t.players] });
  }
  return [...games.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit);
}

export function createApp({ dataDir, storage = createFileStorage(dataDir), corsOrigins, mailer = createMailer(), log = true, review = reviewAccountFromEnv(), liveActivities = createLiveActivityStore(dataDir), webPushKey }: AppOptions) {
  const app = express();
  const { watchlists } = storage;
  const auth = createAuth(storage, mailer, review);

  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  // Text only: no player photos, team logos or links out to the data provider go out to any client, old app builds included.
  app.set('json replacer', (key: string, value: unknown) => (key === 'headshot' || key === 'logo' || key === 'espnUrl' ? undefined : value));
  if (log) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start}ms)`));
      next();
    });
  }
  // App traffic pauses the background Trending warm-up (health checks don't count).
  app.use((req, _res, next) => {
    if (req.path !== '/api/health') touchActivity();
    next();
  });
  app.use(cors(corsOrigins?.length ? { origin: corsOrigins } : undefined));
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    res.json({ name: 'StatLine API', version: VERSION, docs: '/api/health' });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: VERSION, email: mailer.configured ? 'smtp' : 'console' });
  });

  app.use('/api/auth', auth.router);

  // ---- Public player data: no account needed (guests can browse).

  app.get('/api/leagues', (_req, res) => {
    res.json(LEAGUES);
  });

  app.get('/api/search', async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) return res.json([]);
    const league = req.query.league ? String(req.query.league) : undefined;
    res.json(await searchPlayers(q, league));
  });

  app.get('/api/players/:sport/:league/:id', async (req, res) => {
    const { sport, league, id } = req.params;
    res.set('Cache-Control', 'public, max-age=60');
    res.json(await withLeaders(await getPlayer(sport, league, id)));
  });

  app.get('/api/players/:sport/:league/:id/gamelog', async (req, res) => {
    const { sport, league, id } = req.params;
    res.set('Cache-Control', 'public, max-age=60');
    res.json(await getGameLog(sport, league, id));
  });

  // StatLine Player Insight: form, profile and buzz in a short paragraph.
  app.get('/api/players/:sport/:league/:id/insight', async (req, res) => {
    const { sport, league, id } = req.params;
    res.set('Cache-Control', 'public, max-age=600');
    res.json(await getInsight(sport, league, id));
  });

  // Season-by-season career stats, one table per stat category.
  app.get('/api/players/:sport/:league/:id/career', async (req, res) => {
    const { sport, league, id } = req.params;
    res.set('Cache-Control', 'public, max-age=1800');
    res.json(await getCareer(sport, league, id));
  });

  // The league's top 25 for one stat tile on a player card, plus that player when they rank lower.
  app.get('/api/leaders/:sport/:league/:stat', async (req, res) => {
    const { sport, league, stat } = req.params;
    const player = req.query.player ? String(req.query.player) : undefined;
    res.set('Cache-Control', 'public, max-age=300');
    res.json(await getLeaders(sport, league, stat, player));
  });

  // The week's top 25 trending players: /api/trending?league=nba (default: all leagues).
  app.get('/api/trending', async (req, res) => {
    const league = req.query.league ? String(req.query.league) : undefined;
    if (league) leagueOr404(league);
    res.set('Cache-Control', 'public, max-age=300');
    res.json(await getTrending(league));
  });

  // Each team's players ranked by the week's trend score (for a game preview): /api/trending/teams?league=nba&teams=1,2
  app.get('/api/trending/teams', async (req, res) => {
    const league = String(req.query.league ?? '');
    leagueOr404(league);
    const teams = String(req.query.teams ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter((x) => /^\d+$/.test(x))
      .slice(0, 2);
    res.set('Cache-Control', 'public, max-age=300');
    res.json(await getTeamTrending(league, teams));
  });

  // The next 10 games for a player's (current) team, with betting lines where posted.
  app.get('/api/players/:sport/:league/:id/upcoming', async (req, res) => {
    const { sport, league, id } = req.params;
    const player = await getPlayer(sport, league, id);
    res.set('Cache-Control', 'public, max-age=120');
    res.json(player.team?.id ? await getUpcomingGames(sport, league, player.team.id, 10) : []);
  });

  // Closing lines + final scores for up to 12 past games: /api/lines/:sport/:league?ids=1,2,3
  app.get('/api/lines/:sport/:league', async (req, res) => {
    const { sport, league } = req.params;
    const ids = String(req.query.ids ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter((x) => /^\d+$/.test(x))
      .slice(0, 12);
    const lines = await mapLimit(ids, 4, (id) => getGameLines(sport, league, id).catch(() => null));
    res.set('Cache-Control', 'public, max-age=300');
    res.json(lines.filter(Boolean));
  });

  // Upcoming game days per league: /api/game-days?leagues=nba,nfl → { nba: ['20261205', …] }.
  app.get('/api/game-days', async (req, res) => {
    const wanted = String(req.query.leagues ?? '')
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    const leagues = wanted.length ? LEAGUES.filter((l) => wanted.includes(l.key)) : LEAGUES;
    const perLeague = await mapLimit(leagues, 5, (l) => getGameDays(l.sport, l.key).catch(() => [] as string[]));
    res.set('Cache-Control', 'public, max-age=1800');
    res.json(Object.fromEntries(leagues.map((l, i) => [l.key, perLeague[i]])));
  });

  // Latest injury reports per league: /api/injuries?leagues=nba,nfl (default: all).
  app.get('/api/injuries', async (req, res) => {
    const wanted = String(req.query.leagues ?? '')
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    const leagues = wanted.length ? LEAGUES.filter((l) => wanted.includes(l.key)) : LEAGUES;
    const perLeague = await mapLimit(leagues, 5, (l) => getInjuries(l.sport, l.key).catch(() => []));
    res.set('Cache-Control', 'public, max-age=300');
    res.json(perLeague.flat());
  });

  // Every game on a day across leagues: /api/scoreboard?date=YYYYMMDD&leagues=nba,nfl (default: all).
  app.get('/api/scoreboard', async (req, res) => {
    const date = String(req.query.date ?? '');
    if (!/^\d{8}$/.test(date)) throw new HttpError(400, 'date must be YYYYMMDD');
    const wanted = String(req.query.leagues ?? '')
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    const leagues = wanted.length ? LEAGUES.filter((l) => wanted.includes(l.key)) : LEAGUES;
    // Days near today change minute to minute; others barely change.
    const day = Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8));
    const near = Math.abs(day - Date.now()) < 2 * 86_400_000;
    const perLeague = await mapLimit(leagues, 5, (l) => getScoreboard(l.sport, l.key, date, near ? 30_000 : 10 * 60_000).catch(() => []));
    res.set('Cache-Control', `public, max-age=${near ? 20 : 300}`);
    res.json(perLeague.flat());
  });

  app.get('/api/games/:sport/:league/:id', async (req, res) => {
    const { sport, league, id } = req.params;
    res.json(await getBoxScore(sport, league, id));
  });

  app.get('/api/leagues/:league/teams', async (req, res) => {
    const league = leagueOr404(req.params.league);
    res.json(await getTeams(league.sport, league.key));
  });

  app.get('/api/leagues/:league/teams/:teamId/roster', async (req, res) => {
    const league = leagueOr404(req.params.league);
    res.json(await getRoster(league.sport, league.key, req.params.teamId));
  });

  app.get('/api/leagues/:league/teams/:teamId/schedule', async (req, res) => {
    const league = leagueOr404(req.params.league);
    res.set('Cache-Control', 'public, max-age=120');
    res.json(await getTeamSchedule(league.sport, league.key, req.params.teamId));
  });

  // League pages: standings, knockout brackets, the month's games.
  app.get('/api/leagues/:league/standings', async (req, res) => {
    const league = leagueOr404(req.params.league);
    res.set('Cache-Control', 'public, max-age=300');
    res.json(await getStandings(league));
  });
  app.get('/api/leagues/:league/brackets', async (req, res) => {
    const league = leagueOr404(req.params.league);
    res.set('Cache-Control', 'public, max-age=120');
    res.json(await getBrackets(league));
  });
  app.get('/api/leagues/:league/schedule', async (req, res) => {
    const league = leagueOr404(req.params.league);
    res.set('Cache-Control', 'public, max-age=120');
    res.json(await getLeagueMonth(league, String(req.query.month ?? '')));
  });

  // Guests keep their tracked list in the browser and send it here.
  const guestLimiter = rateLimit(60, 60_000);
  app.post('/api/public/feed', guestLimiter, async (req, res) => {
    res.json(await buildFeed(playersFromBody(req.body)));
  });
  app.post('/api/public/timeline', guestLimiter, async (req, res) => {
    res.json(await buildTimeline(playersFromBody(req.body)));
  });
  app.post('/api/public/today', guestLimiter, async (req, res) => {
    res.json(await buildToday(playersFromBody(req.body), parseWindow(req.body?.from, req.body?.to)));
  });

  app.post('/api/public/schedule', guestLimiter, async (req, res) => {
    res.json(await buildSchedule(playersFromBody(req.body)));
  });

  // ---- Push alerts: any device (guest or signed in) can register its APNs token.
  app.post('/api/push/register', guestLimiter, auth.optionalUser, async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const token = typeof b.token === 'string' ? b.token.trim() : '';
    if (!/^[A-Za-z0-9:_-]{32,200}$/.test(token)) throw new HttpError(400, 'A valid device token is required');
    const platform = b.platform === 'android' ? 'android' : 'ios';
    const env = b.env === 'sandbox' ? 'sandbox' : 'production';
    const rawPrefs = (b.prefs ?? {}) as Record<string, unknown>;
    const prefs = { ...DEFAULT_NOTIFICATION_PREFS };
    for (const t of NOTIFICATION_TYPES) if (typeof rawPrefs[t.key] === 'boolean') prefs[t.key] = rawPrefs[t.key] as boolean;
    // Signed-in devices follow the account's watchlist; guests send theirs.
    const players = req.user ? [] : playersFromBody({ players: b.players ?? [] });
    const teams = teamsFromBody(b.teams);
    const games = gamesFromBody(b.games);
    await storage.push.upsert({ token, platform, env, userId: req.user?.id, prefs, players, teams, games, updatedAt: new Date().toISOString() });
    res.json({ ok: true });
  });
  app.post('/api/live-activity/register', guestLimiter, async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      await liveActivities.register({
        token: typeof b.token === 'string' ? b.token : '',
        startToken: typeof b.startToken === 'string' ? b.startToken : undefined,
        activities: Array.isArray(b.activities) ? (b.activities as { id: string; token: string }[]) : undefined,
      });
    } catch (err) {
      throw new HttpError(400, (err as Error).message);
    }
    res.json({ ok: true });
  });
  // ---- Website push (Web Push / VAPID): alerts reach a browser with no StatLine tab open.
  app.get('/api/webpush/key', (_req, res) => {
    res.json({ key: webPushKey ?? null });
  });
  app.post('/api/webpush/register', guestLimiter, auth.optionalUser, async (req, res) => {
    if (!webPushKey) throw new HttpError(503, 'Website push is not set up on this server');
    const b = (req.body ?? {}) as Record<string, unknown>;
    const sub = parseSubscription(b.subscription);
    if (!sub) throw new HttpError(400, 'A valid push subscription is required');
    const rawPrefs = (b.prefs ?? {}) as Record<string, unknown>;
    const prefs = { ...DEFAULT_NOTIFICATION_PREFS };
    for (const t of NOTIFICATION_TYPES) if (typeof rawPrefs[t.key] === 'boolean') prefs[t.key] = rawPrefs[t.key] as boolean;
    const players = req.user ? [] : playersFromBody({ players: b.players ?? [] });
    const teams = teamsFromBody(b.teams);
    const games = gamesFromBody(b.games);
    await storage.push.upsert({ token: webToken(sub.endpoint), platform: 'web', env: 'web', sub, userId: req.user?.id, prefs, players, teams, games, updatedAt: new Date().toISOString() });
    res.json({ ok: true });
  });
  app.post('/api/webpush/unregister', guestLimiter, async (req, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
    if (endpoint) await storage.push.remove(webToken(endpoint));
    res.json({ ok: true });
  });
  app.post('/api/push/unregister', guestLimiter, async (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    if (token) await storage.push.remove(token);
    res.json({ ok: true });
  });

  // ---- Account watchlist: needs a signed-in user.

  const requireUser = auth.requireUser;

  app.get('/api/watchlist', requireUser, async (req, res) => {
    res.json(await watchlists.list(req.user!.id));
  });

  app.post('/api/watchlist', requireUser, async (req, res) => {
    const p = req.body as Partial<PlayerSummary>;
    if (!isPlayer(p)) throw new HttpError(400, 'Body must include id, sport, league and name');
    res.status(201).json(await watchlists.add(req.user!.id, p));
  });

  app.delete('/api/watchlist/:league/:id', requireUser, async (req, res) => {
    res.json(await watchlists.remove(req.user!.id, String(req.params.league), String(req.params.id)));
  });

  app.get('/api/feed', requireUser, async (req, res) => {
    res.json(await buildFeed(await watchlists.list(req.user!.id)));
  });

  app.get('/api/timeline', requireUser, async (req, res) => {
    res.json(await buildTimeline(await watchlists.list(req.user!.id)));
  });

  // Live, finished and upcoming games in the viewer's window (?from=&to=, ISO times).
  app.get('/api/today', requireUser, async (req, res) => {
    res.json(await buildToday(await watchlists.list(req.user!.id), parseWindow(req.query.from, req.query.to)));
  });

  // The tracked players' next games, merged and soonest first.
  app.get('/api/schedule', requireUser, async (req, res) => {
    res.json(await buildSchedule(await watchlists.list(req.user!.id)));
  });

  app.use((_req, _res, next) => next(new HttpError(404, 'Not found')));

  // Express 5 forwards rejected promises from async handlers here.
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof HttpError || err instanceof UpstreamError ? err.status : 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
  });

  return app;
}
