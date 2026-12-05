import type { Href } from 'expo-router';
import type { PlayerRef } from '@player-radar/shared';

export function playerHref(p: PlayerRef): Href {
  return { pathname: '/player/[sport]/[league]/[id]', params: { sport: p.sport, league: p.league, id: p.id } };
}
