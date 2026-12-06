import type { ScoreboardGame } from "./types";

/**
 * The day's most watchable games: live ones first, then national TV and ranked college
 * matchups, soonest first. Shown on Player Watch while the viewer isn't tracking anyone yet.
 */
export function topGames(games: ScoreboardGame[], limit = 6): ScoreboardGame[] {
  const score = (g: ScoreboardGame) =>
    (g.state === "in" ? 100 : g.state === "pre" ? 50 : 0) +
    (g.national ? 20 : 0) +
    (["nba", "nfl", "nhl", "mlb", "wnba"].includes(g.league) ? 10 : 0) +
    g.competitors.filter((c) => c.rank).length * 8;
  return [...games].sort((a, b) => score(b) - score(a) || a.date.localeCompare(b.date)).slice(0, limit);
}
