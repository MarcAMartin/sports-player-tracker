import type { WatchlistStore } from './storage';
import { whenQuiet } from './activity';
import { getGameLog, getPlayer, getUpcomingGames } from './espn';

/**
 * Player Watch warm-up: every few minutes, refresh the profile, game log and team schedule of every
 * player anyone tracks, so opening Player Watch never waits on ESPN. Runs when the app is quiet,
 * a few players at a time. The ESPN calls go through the same caches the requests use.
 */
export function warmTracked(watchlists: WatchlistStore, everyMs = 4 * 60_000): () => void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    const started = Date.now();
    try {
      const players = await watchlists.all();
      const teams = new Map<string, { sport: string; league: string; teamId: string }>();
      for (let i = 0; i < players.length; i += 4) {
        await whenQuiet();
        await Promise.all(
          players.slice(i, i + 4).map(async (p) => {
            const [detail] = await Promise.all([
              getPlayer(p.sport, p.league, p.id).catch(() => null),
              getGameLog(p.sport, p.league, p.id).catch(() => null),
            ]);
            const teamId = detail?.team?.id ?? p.team?.id;
            if (teamId) teams.set(`${p.league}:${teamId}`, { sport: p.sport, league: p.league, teamId });
          }),
        );
      }
      const list = [...teams.values()];
      for (let i = 0; i < list.length; i += 4) {
        await whenQuiet();
        await Promise.all(list.slice(i, i + 4).map((t) => getUpcomingGames(t.sport, t.league, t.teamId, 10).catch(() => null)));
      }
      console.log(`Player Watch warm-up: ${players.length} players, ${list.length} teams in ${Date.now() - started} ms`);
    } catch (err) {
      console.error('Player Watch warm-up failed:', (err as Error).message);
    } finally {
      running = false;
    }
  };
  // Shortly after start-up (after Trending's head start), then on a timer.
  const first = setTimeout(run, 30_000);
  const timer = setInterval(run, everyMs);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
