#!/usr/bin/env node
/**
 * Keep-warm: requests the busiest API endpoints so the server's ESPN caches and the tunnel stay hot
 * while there's little traffic. One pass, then exit: PM2 runs it on a cron (see README "Keep-warm").
 *
 *   pm2 start scripts/keep-warm.mjs --name mystatline-warm --cron-restart "*\/4 * * * *" --no-autorestart
 *   pm2 delete mystatline-warm   # remove it once there's enough real traffic
 *
 * WARM_URL overrides the API (default: the public URL, so the Cloudflare tunnel is exercised too).
 * Read-only GETs, no sign-in: it never touches accounts, watchlists or alerts.
 */

const API = (process.env.WARM_URL || 'https://api.mystatlineapi.com').replace(/\/$/, '');
const TOP_PLAYERS = Number(process.env.WARM_PLAYERS || 6);
const TIMEOUT_MS = 25_000;

const results = [];

async function hit(path) {
  const t = Date.now();
  try {
    const res = await fetch(API + path, {
      headers: { Accept: 'application/json', 'User-Agent': 'StatLine-keep-warm/1' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = res.ok ? await res.json() : null;
    results.push({ path, status: res.status, ms: Date.now() - t });
    return body;
  } catch (err) {
    results.push({ path, status: 0, ms: Date.now() - t, error: err.name === 'TimeoutError' ? 'timeout' : err.message });
    return null;
  }
}

/** YYYYMMDD in US Eastern, the day the Games tab opens on. */
function easternDay(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}${p.month}${p.day}`;
}

async function main() {
  const started = Date.now();
  await hit('/api/health');
  const leagues = (await hit('/api/leagues')) ?? [];

  // Games tab: today's scoreboard (and tomorrow's, for evening visitors), game days, injuries.
  await Promise.all([hit(`/api/scoreboard?date=${easternDay()}`), hit(`/api/scoreboard?date=${easternDay(1)}`), hit('/api/game-days'), hit('/api/injuries')]);

  // Trending boards: all leagues, then each league, two at a time.
  const trending = await hit('/api/trending');
  const keys = leagues.map((l) => l.key).filter(Boolean);
  for (let i = 0; i < keys.length; i += 2) await Promise.all(keys.slice(i, i + 2).map((k) => hit(`/api/trending?league=${encodeURIComponent(k)}`)));

  // The most-viewed player pages: the top trending players overall.
  const players = (trending?.players ?? []).slice(0, TOP_PLAYERS);
  for (const tp of players) {
    const pl = tp.player ?? tp;
    if (!pl?.sport || !pl?.league || !pl?.id) continue;
    const base = `/api/players/${encodeURIComponent(pl.sport)}/${encodeURIComponent(pl.league)}/${encodeURIComponent(pl.id)}`;
    await Promise.all([hit(base), hit(`${base}/gamelog`), hit(`${base}/insight`), hit(`${base}/career`)]);
  }

  const failed = results.filter((r) => r.status !== 200);
  const slow = [...results].sort((a, b) => b.ms - a.ms)[0];
  console.log(
    `${new Date().toISOString()} warm: ${results.length - failed.length}/${results.length} ok in ${Date.now() - started} ms` +
      (slow ? `, slowest ${slow.path} ${slow.ms} ms` : '') +
      (failed.length ? `; failed: ${failed.map((f) => `${f.path} (${f.error ?? f.status})`).join(', ')}` : ''),
  );
}

main().catch((err) => {
  console.error(`${new Date().toISOString()} warm crashed:`, err);
  process.exitCode = 1;
});
