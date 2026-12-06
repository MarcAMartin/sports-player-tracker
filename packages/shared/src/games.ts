import type { BoxScore, ScoreboardGame, ScoringPlay } from "./types";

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

/** True when a scoring play involves the player: ESPN lists them on it, or names them in its text. */
export function isPlayerScore(play: ScoringPlay, player: { id: string; name?: string }): boolean {
  if (play.athleteIds.includes(player.id)) return true;
  const name = player.name?.trim().toLowerCase();
  return !!name && name.length > 3 && play.text.toLowerCase().includes(name);
}

/** "1st Quarter", "2nd Period", "OT", "Top 7th"… used to group scoring plays. */
export function periodName(sport: string, n: number): string {
  const ord = (k: number) => `${k}${k % 10 === 1 && k % 100 !== 11 ? 'st' : k % 10 === 2 && k % 100 !== 12 ? 'nd' : k % 10 === 3 && k % 100 !== 13 ? 'rd' : 'th'}`;
  if (sport === 'baseball') return `${ord(n)} Inning`;
  if (sport === 'soccer') return n === 1 ? '1st Half' : n === 2 ? '2nd Half' : 'Extra Time';
  const regulation = sport === 'hockey' ? 3 : 4;
  if (n <= regulation) return `${ord(n)} ${sport === 'hockey' ? 'Period' : 'Quarter'}`;
  const ot = n - regulation;
  return ot === 1 ? 'Overtime' : `${ord(ot)} Overtime`;
}

/**
 * Where to draw the ball on a field with the away end zone on the left and the home end zone on the
 * right. Positions are 0-100 across the field of play.
 */
export function fieldPosition(g: Pick<BoxScore, 'teams' | 'situation'>): { ball: number; lineToGain?: number; offense: 'home' | 'away' } | undefined {
  const s = g.situation;
  if (s?.yardsToEndzone == null || !s.possession) return undefined;
  const offense = g.teams.find((t) => t.team.id === s.possession)?.homeAway;
  if (offense !== 'home' && offense !== 'away') return undefined;
  // The away offense drives right toward the home end zone; the home offense drives left.
  const ball = offense === 'away' ? 100 - s.yardsToEndzone : s.yardsToEndzone;
  const dir = offense === 'away' ? 1 : -1;
  const lineToGain = s.distance != null && s.down != null ? Math.min(100, Math.max(0, ball + dir * s.distance)) : undefined;
  return { ball, lineToGain, offense };
}
