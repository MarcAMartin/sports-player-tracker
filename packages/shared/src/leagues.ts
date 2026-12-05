import type { League } from './types';

export const LEAGUES: League[] = [
  { key: 'nba', sport: 'basketball', name: 'National Basketball Association', short: 'NBA' },
  { key: 'wnba', sport: 'basketball', name: "Women's National Basketball Association", short: 'WNBA' },
  { key: 'nfl', sport: 'football', name: 'National Football League', short: 'NFL' },
  { key: 'mlb', sport: 'baseball', name: 'Major League Baseball', short: 'MLB' },
  { key: 'nhl', sport: 'hockey', name: 'National Hockey League', short: 'NHL' },
  { key: 'eng.1', sport: 'soccer', name: 'English Premier League', short: 'EPL' },
  { key: 'usa.1', sport: 'soccer', name: 'Major League Soccer', short: 'MLS' },
  { key: 'mens-college-basketball', sport: 'basketball', name: "NCAA Men's Basketball", short: 'NCAAM' },
  { key: 'womens-college-basketball', sport: 'basketball', name: "NCAA Women's Basketball", short: 'NCAAW' },
  { key: 'college-football', sport: 'football', name: 'NCAA Football', short: 'NCAAF' },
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
