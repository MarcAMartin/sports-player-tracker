import type { League } from './types';

export const LEAGUES: League[] = [
  { key: 'nba', sport: 'basketball', name: 'National Basketball Association', short: 'NBA' },
  { key: 'wnba', sport: 'basketball', name: "Women's National Basketball Association", short: 'WNBA' },
  { key: 'nfl', sport: 'football', name: 'National Football League', short: 'NFL' },
  { key: 'mlb', sport: 'baseball', name: 'Major League Baseball', short: 'MLB' },
  { key: 'double-a', sport: 'baseball', name: 'Double-A', short: 'AA' },
  { key: 'nhl', sport: 'hockey', name: 'National Hockey League', short: 'NHL' },
  { key: 'eng.1', sport: 'soccer', name: 'English Premier League', short: 'EPL' },
  { key: 'usa.1', sport: 'soccer', name: 'Major League Soccer', short: 'MLS' },
  { key: 'mens-college-basketball', sport: 'basketball', name: "NCAA Men's Basketball", short: 'NCAAM' },
  { key: 'womens-college-basketball', sport: 'basketball', name: "NCAA Women's Basketball", short: 'NCAAW' },
  { key: 'college-football', sport: 'football', name: 'NCAA Football', short: 'NCAAF' },
  { key: 'college-baseball', sport: 'baseball', name: 'NCAA Baseball', short: 'NCAA BB' },
];

export function findLeague(key: string): League | undefined {
  const k = key.toLowerCase();
  return LEAGUES.find((l) => l.key === k);
}

export function leagueLabel(key: string): string {
  return findLeague(key)?.short ?? key.toUpperCase();
}

export const SPORT_EMOJI: Record<string, string> = {
  basketball: '🏀',
  football: '🏈',
  baseball: '⚾',
  hockey: '🏒',
  soccer: '⚽',
};

/** Leagues whose Games page filters by conference (college) or by league (Double-A: Eastern / Southern / Texas). */
export function hasConferences(key: string): boolean {
  return key.includes('college') || key === 'double-a';
}

/** The Games page's default league order: the big US leagues first, then college, the minors and soccer. */
const GAMES_PRIORITY = ['nba', 'nfl', 'mlb', 'nhl', 'wnba', 'college-football', 'mens-college-basketball', 'womens-college-basketball', 'college-baseball', 'double-a', 'eng.1', 'usa.1'];

/**
 * Leagues in the viewer's order (league keys, from the cog), else the default one. Leagues missing from a saved
 * order (added since) keep their default place relative to each other, after the saved ones.
 */
export function orderLeagues(order: readonly string[] = []): League[] {
  const rank = (keys: readonly string[], k: string) => (keys.indexOf(k) + 1 || 999);
  return [...LEAGUES].sort((a, b) => rank(order, a.key) - rank(order, b.key) || rank(GAMES_PRIORITY, a.key) - rank(GAMES_PRIORITY, b.key));
}

/** `order` with `key` moved one place up (-1) or down (+1); `order` is the full list of keys as shown. */
export function moveLeague(order: readonly string[], key: string, by: -1 | 1): string[] {
  const out = [...order];
  const i = out.indexOf(key);
  const j = i + by;
  if (i < 0 || j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
