import { useMemo } from 'react';
import { parseFollowedGames, toggledFollowedGames, type FollowedGame } from '@player-radar/shared';
import { kv } from './storage';
import { setPref, usePref } from './prefs';

/** Games followed with the bell on their match preview (JSON list), sent with the push registration. */
export const FOLLOWED_GAMES_KEY = 'statline.followedGames';

export function useFollowedGames(): FollowedGame[] {
  const raw = usePref(FOLLOWED_GAMES_KEY, '');
  return useMemo(() => parseFollowedGames(raw), [raw]);
}

/** Follow or unfollow a game; returns whether it's followed now. */
export function toggleFollowedGame(game: FollowedGame): boolean {
  let current: FollowedGame[] = [];
  try {
    current = parseFollowedGames(kv.get(FOLLOWED_GAMES_KEY));
  } catch {}
  const { list, on } = toggledFollowedGames(current, game);
  setPref(FOLLOWED_GAMES_KEY, JSON.stringify(list));
  return on;
}
