import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { LEAGUES, findLeague, type FeedCard, type PlayerSummary, type TimelineEvent } from '@player-radar/shared';
import { createAuth } from './auth';
import { HttpError } from './errors';
import { UpstreamError, getGameLog, getNews, getPlayer, getRoster, getTeams, searchPlayers } from './espn';
import { createMailer, type Mailer } from './mailer';
import { Watchlists } from './watchlist';

export interface AppOptions {
  dataDir: string;
  corsOrigins?: string[];
  mailer?: Mailer;
  /** Log one line per request (on by default; off in tests). */
  log?: boolean;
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

export function createApp({ dataDir, corsOrigins, mailer = createMailer(), log = true }: AppOptions) {
  const app = express();
  const watchlists = new Watchlists(dataDir);
  const auth = createAuth(dataDir, mailer);

  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  if (log) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start}ms)`));
      next();
    });
  }
  app.use(cors(corsOrigins?.length ? { origin: corsOrigins } : undefined));
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    res.json({ name: 'Player Radar API', version: VERSION, docs: '/api/health' });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: VERSION, email: mailer.configured ? 'smtp' : 'console' });
  });

  app.use('/api/auth', auth.router);

  // Everything below needs a signed-in user.
  app.use('/api', auth.requireUser);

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
    res.json(await getPlayer(sport, league, id));
  });

  app.get('/api/players/:sport/:league/:id/gamelog', async (req, res) => {
    const { sport, league, id } = req.params;
    res.set('Cache-Control', 'public, max-age=60');
    res.json(await getGameLog(sport, league, id));
  });

  app.get('/api/leagues/:league/teams', async (req, res) => {
    const league = leagueOr404(req.params.league);
    res.json(await getTeams(league.sport, league.key));
  });

  app.get('/api/leagues/:league/teams/:teamId/roster', async (req, res) => {
    const league = leagueOr404(req.params.league);
    res.json(await getRoster(league.sport, league.key, req.params.teamId));
  });

  app.get('/api/news', async (req, res) => {
    if (req.query.league) {
      const league = leagueOr404(String(req.query.league));
      return res.json(await getNews(league.sport, league.key));
    }
    // Mixed top stories from the major leagues.
    const majors = LEAGUES.filter((l) => ['nba', 'nfl', 'mlb', 'nhl', 'eng.1'].includes(l.key));
    const lists = await Promise.all(majors.map((l) => getNews(l.sport, l.key, 8).catch(() => [])));
    const all = lists.flat().sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''));
    res.json(all.slice(0, 30));
  });

  app.get('/api/watchlist', async (req, res) => {
    res.json(await watchlists.list(req.user!.id));
  });

  app.post('/api/watchlist', async (req, res) => {
    const p = req.body as Partial<PlayerSummary>;
    if (!p?.id || !p.sport || !p.league || !p.name) {
      throw new HttpError(400, 'Body must include id, sport, league and name');
    }
    res.status(201).json(await watchlists.add(req.user!.id, p as PlayerSummary));
  });

  app.delete('/api/watchlist/:league/:id', async (req, res) => {
    res.json(await watchlists.remove(req.user!.id, req.params.league, req.params.id));
  });

  app.get('/api/feed', async (req, res) => {
    const list = await watchlists.list(req.user!.id);
    const cards = await mapLimit(list, 4, async (player): Promise<FeedCard> => {
      try {
        const [detail, log] = await Promise.all([
          getPlayer(player.sport, player.league, player.id),
          getGameLog(player.sport, player.league, player.id).catch(() => null),
        ]);
        return {
          player: { ...player, headshot: detail.headshot ?? player.headshot, team: detail.team ?? player.team },
          highlights: detail.highlights,
          game: detail.game,
          gameLabel: detail.gameLabel,
          lastGame: log?.games[0],
          lastGameLabels: log?.labels,
          news: detail.news[0],
        };
      } catch (err) {
        return { player, highlights: [], error: (err as Error).message };
      }
    });
    res.json(cards);
  });

  // Recent games and news for every tracked player, newest first.
  app.get('/api/timeline', async (req, res) => {
    const list = await watchlists.list(req.user!.id);
    const perPlayer = await mapLimit(list, 4, async (player): Promise<TimelineEvent[]> => {
      const [detail, log] = await Promise.all([
        getPlayer(player.sport, player.league, player.id).catch(() => null),
        getGameLog(player.sport, player.league, player.id).catch(() => null),
      ]);
      const who: PlayerSummary = { ...player, headshot: detail?.headshot ?? player.headshot, team: detail?.team ?? player.team };
      const games: TimelineEvent[] = (log?.games ?? []).slice(0, 6).map((g) => ({
        id: `game:${player.league}:${player.id}:${g.eventId}`,
        type: 'game',
        date: g.date,
        player: who,
        game: g,
        labels: log!.labels,
      }));
      const news: TimelineEvent[] = (detail?.news ?? []).slice(0, 4).map((n) => ({
        id: `news:${player.league}:${player.id}:${n.id}`,
        type: 'news',
        date: n.published ?? '',
        player: who,
        news: n,
      }));
      return [...games, ...news];
    });
    const events = perPlayer
      .flat()
      .filter((e) => e.date)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 80);
    res.json(events);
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
