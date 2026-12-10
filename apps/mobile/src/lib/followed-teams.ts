import { useMemo } from 'react';
import { MAX_FOLLOWED_TEAMS, type FollowedTeam } from '@player-radar/shared';
import { kv } from './storage';
import { setPref, usePref } from './prefs';

/** Teams followed with the bell on their team page (JSON list), sent with the push registration. */
export const FOLLOWED_TEAMS_KEY = 'statline.followedTeams';

export function parseFollowedTeams(raw: string): FollowedTeam[] {
  try {
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((t) => t && typeof t.id === 'string' && typeof t.league === 'string') : [];
  } catch {
    return [];
  }
}

export function useFollowedTeams(): FollowedTeam[] {
  const raw = usePref(FOLLOWED_TEAMS_KEY, '');
  return useMemo(() => parseFollowedTeams(raw), [raw]);
}

export const isFollowedTeam = (list: FollowedTeam[], league: string, id: string) => list.some((t) => t.league === league && t.id === id);

/** Follow or unfollow a team; returns whether it's followed now. */
export function toggleFollowedTeam(team: FollowedTeam): boolean {
  let list: FollowedTeam[] = [];
  try {
    list = parseFollowedTeams(kv.get(FOLLOWED_TEAMS_KEY) ?? '');
  } catch {}
  const on = !isFollowedTeam(list, team.league, team.id);
  const next = on ? [team, ...list].slice(0, MAX_FOLLOWED_TEAMS) : list.filter((t) => !(t.league === team.league && t.id === team.id));
  setPref(FOLLOWED_TEAMS_KEY, JSON.stringify(next));
  return on;
}
