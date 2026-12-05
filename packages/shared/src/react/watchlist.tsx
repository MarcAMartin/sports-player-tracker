import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { playerKey, type ApiClient } from "../client";
import type { FeedCard, PlayerSummary, ScheduleGame, TimelineEvent, TodayGame, WatchlistEntry } from "../types";

/** Device-local storage for a guest's tracked players (localStorage in the browser). */
export interface LocalWatchlistStore {
  load(): WatchlistEntry[];
  save(list: WatchlistEntry[]): void;
}

interface WatchlistValue {
  /** `account`: saved on the server. `local`: guest, saved on this device only. */
  mode: "account" | "local";
  entries: WatchlistEntry[];
  ready: boolean;
  error?: string;
  isFollowing: (p: { id: string; league: string }) => boolean;
  toggle: (p: PlayerSummary) => Promise<void>;
  refresh: () => Promise<void>;
  /** Feed cards / timeline for the tracked players, from whichever endpoint fits the mode. */
  loadFeed: () => Promise<FeedCard[]>;
  loadTimeline: () => Promise<TimelineEvent[]>;
  /** Games in a window, e.g. the start of today to the end of tomorrow in the viewer's time zone. */
  loadToday: (window?: { from: string; to: string }) => Promise<TodayGame[]>;
  /** The tracked players' next games, merged and soonest first. */
  loadSchedule: () => Promise<ScheduleGame[]>;
}

const Ctx = createContext<WatchlistValue | null>(null);

function slim(p: PlayerSummary): PlayerSummary {
  const { id, sport, league, name, shortName, headshot, position, jersey, team } = p;
  return { id, sport, league, name, shortName, headshot, position, jersey, team };
}

/**
 * Signed in: the watchlist lives on the server so it follows you to every device. Pass `carryOver`
 * to move a guest's device-local list into the account once.
 * Guest: pass `local` and the list is kept on this device only.
 */
export function WatchlistProvider({
  api,
  local,
  carryOver,
  children,
}: {
  api: ApiClient;
  local?: LocalWatchlistStore;
  carryOver?: LocalWatchlistStore;
  children: ReactNode;
}) {
  const [entries, setEntries] = useState<WatchlistEntry[]>(() => (local ? local.load() : []));
  const [ready, setReady] = useState(!!local);
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    if (local) {
      setEntries(local.load());
      return;
    }
    try {
      setEntries(await api.watchlist());
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReady(true);
    }
  }, [api, local]);

  useEffect(() => {
    if (local) return;
    let live = true;
    (async () => {
      try {
        let list: WatchlistEntry[] | undefined;
        const pending = carryOver?.load() ?? [];
        if (pending.length) {
          // Oldest first, so the newest guest pick ends up on top.
          for (const p of [...pending].reverse()) list = await api.follow(slim(p));
          carryOver!.save([]);
        }
        list ??= await api.watchlist();
        if (live) {
          setEntries(list);
          setError(undefined);
        }
      } catch (e) {
        if (live) setError((e as Error).message);
      } finally {
        if (live) setReady(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [api, local, carryOver]);

  const keys = useMemo(() => new Set(entries.map(playerKey)), [entries]);
  const isFollowing = useCallback((p: { id: string; league: string }) => keys.has(`${p.league}:${p.id}`), [keys]);

  const toggle = useCallback(
    async (p: PlayerSummary) => {
      const following = keys.has(playerKey(p));
      const next = following
        ? entries.filter((e) => playerKey(e) !== playerKey(p))
        : [{ ...slim(p), addedAt: new Date().toISOString() }, ...entries];
      if (local) {
        local.save(next);
        setEntries(next);
        return;
      }
      const previous = entries;
      // Optimistic update; roll back if the server says no.
      setEntries(next);
      try {
        setEntries(following ? await api.unfollow(p) : await api.follow(slim(p)));
      } catch (e) {
        setEntries(previous);
        setError((e as Error).message);
      }
    },
    [api, entries, keys, local],
  );

  const loadFeed = useCallback(
    () => (local ? (entries.length ? api.publicFeed(entries) : Promise.resolve([])) : api.feed()),
    [api, local, entries],
  );
  const loadTimeline = useCallback(
    () => (local ? (entries.length ? api.publicTimeline(entries) : Promise.resolve([])) : api.timeline()),
    [api, local, entries],
  );

  const loadToday = useCallback(
    (window?: { from: string; to: string }) =>
      local ? (entries.length ? api.publicToday(entries, window) : Promise.resolve([])) : api.today(window),
    [api, local, entries],
  );

  const loadSchedule = useCallback(
    () => (local ? (entries.length ? api.publicSchedule(entries) : Promise.resolve([])) : api.schedule()),
    [api, local, entries],
  );

  const value = useMemo<WatchlistValue>(
    () => ({ mode: local ? "local" : "account", entries, ready, error, isFollowing, toggle, refresh, loadFeed, loadTimeline, loadToday, loadSchedule }),
    [local, entries, ready, error, isFollowing, toggle, refresh, loadFeed, loadTimeline, loadToday, loadSchedule],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWatchlist(): WatchlistValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWatchlist must be used inside <WatchlistProvider>");
  return v;
}
