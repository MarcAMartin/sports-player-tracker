import type { PlayerRef } from "@player-radar/shared";

export function playerHref(p: PlayerRef): string {
  return `/player/${encodeURIComponent(p.sport)}/${encodeURIComponent(p.league)}/${encodeURIComponent(p.id)}`;
}

/** Box score page for one game; `player` highlights that player's row. */
export function gameHref(g: { sport: string; league: string; eventId: string }, player?: string, focus = false): string {
  const base = `/game/${encodeURIComponent(g.sport)}/${encodeURIComponent(g.league)}/${encodeURIComponent(g.eventId)}`;
  return player ? `${base}?player=${encodeURIComponent(player)}${focus ? "&focus=1" : ""}` : base;
}

/** A team's page: trending players, season schedule with results, roster. */
export function teamHref(league: string, teamId: string): string {
  return `/team/${encodeURIComponent(league)}/${encodeURIComponent(teamId)}`;
}

/** A league's standings (with any knockout bracket) or month-by-month schedule. */
export function leagueHref(league: string, tab: "standings" | "schedule" | "brackets" = "standings"): string {
  return `/league/${encodeURIComponent(league)}${tab === "standings" ? "" : `?tab=${tab}`}`;
}
