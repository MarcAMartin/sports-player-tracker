"use client";

import { useSyncExternalStore } from "react";
import { orderLeagues } from "@player-radar/shared";

/** Leagues the viewer turned off on the Games page (league keys), remembered in this browser. */
const KEY = "statline.hiddenLeagues";
/** The viewer's league order on the Games page (league keys); none saved = the default order. */
const ORDER_KEY = "statline.leagueOrder";
const EVENT = "statline:hidden-leagues";
const NONE: string[] = [];

const caches = new Map<string, { raw: string | null; list: string[] }>();

function readList(key: string): string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {}
  // Same string, same array: useSyncExternalStore needs a stable snapshot.
  const hit = caches.get(key);
  if (hit && raw === hit.raw) return hit.list;
  let list = NONE;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) list = parsed.filter((k): k is string => typeof k === "string");
  } catch {}
  caches.set(key, { raw, list });
  return list;
}
const read = () => readList(KEY);
const readOrder = () => readList(ORDER_KEY);

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // another tab changed it
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function write(key: string, keys: string[] | null) {
  try {
    if (keys) localStorage.setItem(key, JSON.stringify([...new Set(keys)]));
    else localStorage.removeItem(key);
  } catch {
    // Private mode etc.: it just won't be remembered.
  }
  window.dispatchEvent(new Event(EVENT));
}

export const setHiddenLeagues = (keys: string[]) => write(KEY, keys);
/** Save the league order (every league key, as shown); null, or the default order itself, clears it. */
export const setLeagueOrder = (keys: string[] | null) =>
  write(ORDER_KEY, keys && keys.join(",") !== orderLeagues().map((l) => l.key).join(",") ? keys : null);

export function toggleHiddenLeague(key: string) {
  const now = read();
  setHiddenLeagues(now.includes(key) ? now.filter((k) => k !== key) : [...now, key]);
}

/** League keys hidden on the Games page; empty = every league shown (the default). */
export function useHiddenLeagues(): string[] {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

/** The viewer's league order (league keys); empty = the default order. */
export function useLeagueOrder(): string[] {
  return useSyncExternalStore(subscribe, readOrder, () => NONE);
}
