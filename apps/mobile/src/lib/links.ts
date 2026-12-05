import type { PlayerRef } from '@player-radar/shared';
import type { Href } from 'expo-router';

export function playerHref(p: PlayerRef): Href {
  return { pathname: '/player/[sport]/[league]/[id]', params: { sport: p.sport, league: p.league, id: p.id } };
}

/** Box score / match preview for one game; `player` highlights that player's row. */
export function gameHref(g: { sport: string; league: string; eventId: string }, player?: string): Href {
  return {
    pathname: '/game/[sport]/[league]/[id]',
    params: { sport: g.sport, league: g.league, id: g.eventId, ...(player ? { player } : {}) },
  };
}

/** YYYYMMDD for a local date (what the scoreboard endpoint takes). */
export function ymd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
