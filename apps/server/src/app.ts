import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { LEAGUES, findLeague, type FeedCard, type PlayerSummary } from '@player-radar/shared';
import { UpstreamError, getGameLog, getNews, getPlayer, getRoster, getTeams, searchPlayers } from './espn';
import { WatchlistStore } from './watchlist';

export interface AppOptions {
  dataDir: string;
  apiToken?: string;
  corsOrigins?: string[];
}

const VERSION = '0.1.0';

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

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

export function createApp({ dataDir, apiToken, corsOrigins }: AppOptions) {
  const app = express();
  const watchlist = new WatchlistStore(dataDir);

  app.disable('x-powered-by');
  app.use(cors(corsOrigins?.length ? { origin: corsOrigins } : undefined));
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    res.json({ name: 'Player Radar API', version: VERSION, docs: '/api/health' });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: VERSION, auth: Boolean(apiToken) });
  });

  // Optional bearer-token guard for everything below.
  app.use('/api', (req, _res, next) => {
    if (!apiToken) return next();
    if (req.headers.authorization === `Bearer ${apiToken}`) return next();
    next(new HttpError(401, 'Missing or invalid API token'));
  });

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

  app.get('/api/watchlist', async (_req, res) => {
    res.json(await watchlist.list());
  });

  app.post('/api/watchlist', async (req, res) => {
    const p = req.body as Partial<PlayerSummary>;
    if (!p?.id || !p.sport || !p.league || !p.name) {
      throw new HttpError(400, 'Body must include id, sport, league and name');
    }
    res.status(201).json(await watchlist.add(p as PlayerSummary));
  });

  app.delete('/api/watchlist/:league/:id', async (req, res) => {
    res.json(await watchlist.remove(req.params.league, req.params.id));
  });

  app.get('/api/feed', async (_req, res) => {
    const list = await watchlist.list();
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

  app.use((_req, _res, next) => next(new HttpError(404, 'Not found')));

  // Express 5 forwards rejected promises from async handlers here.
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof HttpError || err instanceof UpstreamError ? err.status : 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
  });

  return app;
}
