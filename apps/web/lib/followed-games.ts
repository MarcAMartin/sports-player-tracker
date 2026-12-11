"use client";

import { useSyncExternalStore } from "react";
import { parseFollowedGames, toggledFollowedGames, type FollowedGame } from "@player-radar/shared";

/** Games followed with the bell on their match preview, remembered in this browser. */
const KEY = "statline.followedGames";
const EVENT = "statline:followed-games";
const NONE: FollowedGame[] = [];

let cache: { raw: string | null; list: FollowedGame[] } = { raw: null, list: NONE };

function read(): FollowedGame[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw === cache.raw) return cache.list;
  cache = { raw, list: raw ? parseFollowedGames(raw) : NONE };
  return cache.list;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // another tab changed it
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useFollowedGames(): FollowedGame[] {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

/** Follow or unfollow a game; returns whether it's followed now. */
export function toggleFollowedGame(game: FollowedGame): boolean {
  const { list, on } = toggledFollowedGames(read(), game);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
  return on;
}
