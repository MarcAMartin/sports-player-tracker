/** A single game followed with the bell on its match preview: one alert when it starts. */
export interface FollowedGame {
  league: string;
  sport: string;
  eventId: string;
  /** "BLU @ VMI", for the alert text. */
  name: string;
  /** Scheduled start (ISO). Games are dropped from the list a day after it. */
  date: string;
}

/** The most games one device can follow at once. */
export const MAX_FOLLOWED_GAMES = 50;

/** The followed games still worth keeping: not more than a day past their start. */
export function activeFollowedGames(list: FollowedGame[], now = Date.now()): FollowedGame[] {
  return list.filter((g) => {
    const t = Date.parse(g.date);
    return Number.isNaN(t) || now - t < 24 * 3600_000;
  });
}

/** Parses a stored list, skipping anything malformed. */
export function parseFollowedGames(raw: string | null | undefined): FollowedGame[] {
  try {
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list)
      ? list.filter((g) => g && typeof g.eventId === 'string' && typeof g.league === 'string' && typeof g.sport === 'string')
      : [];
  } catch {
    return [];
  }
}

export const isFollowedGame = (list: FollowedGame[], league: string, eventId: string) =>
  list.some((g) => g.league === league && g.eventId === eventId);

/** The list after following or unfollowing `game`, and whether it's followed now. */
export function toggledFollowedGames(list: FollowedGame[], game: FollowedGame, now = Date.now()): { list: FollowedGame[]; on: boolean } {
  const live = activeFollowedGames(list, now);
  const on = !isFollowedGame(live, game.league, game.eventId);
  return {
    on,
    list: on ? [game, ...live].slice(0, MAX_FOLLOWED_GAMES) : live.filter((g) => !(g.league === game.league && g.eventId === game.eventId)),
  };
}
