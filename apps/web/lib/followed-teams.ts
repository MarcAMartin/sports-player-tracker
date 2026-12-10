"use client";

import { useSyncExternalStore } from "react";
import { MAX_FOLLOWED_TEAMS, type FollowedTeam } from "@player-radar/shared";

/** Teams followed with the bell on their team page, remembered in this browser. */
const KEY = "statline.followedTeams";
const EVENT = "statline:followed-teams";
const NONE: FollowedTeam[] = [];

let cache: { raw: string | null; list: FollowedTeam[] } = { raw: null, list: NONE };

function read(): FollowedTeam[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw === cache.raw) return cache.list;
  let list = NONE;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) list = parsed.filter((t) => t && typeof t.id === "string" && typeof t.league === "string");
  } catch {}
  cache = { raw, list };
  return list;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // another tab changed it
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useFollowedTeams(): FollowedTeam[] {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

export const isFollowedTeam = (list: FollowedTeam[], league: string, id: string) => list.some((t) => t.league === league && t.id === id);

/** Follow or unfollow a team; returns whether it's followed now. */
export function toggleFollowedTeam(team: FollowedTeam): boolean {
  const list = read();
  const on = !isFollowedTeam(list, team.league, team.id);
  const next = on ? [team, ...list].slice(0, MAX_FOLLOWED_TEAMS) : list.filter((t) => !(t.league === team.league && t.id === team.id));
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
  return on;
}
