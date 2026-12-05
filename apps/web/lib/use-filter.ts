"use client";

import { useCallback, useEffect, useState } from "react";

export type Sort = "added" | "name" | "league";

export interface Filter {
  /** League keys to show; empty = all leagues. */
  leagues: string[];
  /** Player keys (`league:id`) to show; empty = everyone. */
  players: string[];
  /** Free-text search (Tracker). */
  query: string;
  sort: Sort;
}

const EMPTY: Filter = { leagues: [], players: [], query: "", sort: "added" };

function load(key: string): Filter {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return raw ? { ...EMPTY, ...raw } : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Filter state remembered per page in this browser, so "just these players" sticks between visits. */
export function useFilter(page: "games" | "tracker") {
  const key = `player-radar.filter.${page}`;
  const [filter, setFilter] = useState<Filter>(() => load(key));

  useEffect(() => {
    // Search text is per-visit; leagues, players and sort are remembered.
    const { query: _q, ...keep } = filter;
    void _q;
    window.localStorage.setItem(key, JSON.stringify(keep));
  }, [key, filter]);

  const update = useCallback((patch: Partial<Filter>) => setFilter((f) => ({ ...f, ...patch })), []);
  const clear = useCallback(() => setFilter((f) => ({ ...EMPTY, sort: f.sort })), []);
  return { filter, update, clear };
}

export function matchesFilter(f: Filter, p: { id: string; league: string; name: string; team?: { name?: string; abbreviation?: string }; position?: string }) {
  if (f.leagues.length && !f.leagues.includes(p.league)) return false;
  if (f.players.length && !f.players.includes(`${p.league}:${p.id}`)) return false;
  const q = f.query.trim().toLowerCase();
  if (q) {
    const hay = [p.name, p.team?.name, p.team?.abbreviation, p.position].filter(Boolean).join(" ").toLowerCase();
    if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}
