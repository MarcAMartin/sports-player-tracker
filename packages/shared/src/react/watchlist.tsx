import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  /**
   * Changes only once the tracked list is saved (on the server when signed in). Pages refetch
   * their data when it changes, so they never load from a list the server hasn't stored yet.
   */
  revision: string;
  ready: boolean;
  error?: string;
  isFollowing: (p: { id: string; league: string }) => boolean;
  toggle: (p: PlayerSummary) => Promise<void>;
  /** Reload the saved list (signed in: from the server, e.g. to pick up edits made on another device). */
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
function sameList(a: WatchlistEntry[], b: WatchlistEntry[]) {
  return a.length === b.length && a.every((e, i) => playerKey(e) === playerKey(b[i]!));
}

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
  const [entries, setEntriesState] = useState<WatchlistEntry[]>(() => (local ? local.load() : []));
  // What's actually saved: the server's latest answer when signed in, the device copy for guests.
  const [saved, setSaved] = useState<WatchlistEntry[]>(entries);
  const [ready, setReady] = useState(!!local);
  const [error, setError] = useState<string>();
  // Always the newest list, so quick taps build on each other instead of on a stale render.
  const latest = useRef(entries);
  const setEntries = useCallback((list: WatchlistEntry[]) => {
    latest.current = list;
    setEntriesState(list);
  }, []);
  // Each server write gets a number; only the newest write's answer is applied.
  const writeSeq = useRef(0);

  const refresh = useCallback(async () => {
    if (local) {
      const list = local.load();
      setEntries(list);
      setSaved(list);
      return;
    }
    // A tap made while this request is out wins: its own server answer is newer than ours.
    const seq = writeSeq.current;
    try {
      const list = await api.watchlist();
      if (seq !== writeSeq.current) return;
      // Polled regularly (to pick up changes made on another device), so skip no-op updates.
      if (sameList(list, latest.current)) {
        setError(undefined);
        return;
      }
      setEntries(list);
      setSaved(list);
      setError(undefined);
    } catch (e) {
      if (seq === writeSeq.current) setError((e as Error).message);
    } finally {
      setReady(true);
    }
  }, [api, local, setEntries]);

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
          setSaved(list);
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
  }, [api, local, carryOver, setEntries]);

  const keys = useMemo(() => new Set(entries.map(playerKey)), [entries]);
  const isFollowing = useCallback((p: { id: string; league: string }) => keys.has(`${p.league}:${p.id}`), [keys]);

  const toggle = useCallback(
    async (p: PlayerSummary) => {
      const current = latest.current;
      const key = playerKey(p);
      const following = current.some((e) => playerKey(e) === key);
      const next = following ? current.filter((e) => playerKey(e) !== key) : [{ ...slim(p), addedAt: new Date().toISOString() }, ...current];
      if (local) {
        local.save(next);
        setEntries(next);
        setSaved(next);
        return;
      }
      // Optimistic update; the server's answer replaces it (or rolls it back on error).
      setEntries(next);
      const seq = ++writeSeq.current;
      try {
        const list = following ? await api.unfollow(p) : await api.follow(slim(p));
        if (seq !== writeSeq.current) return; // a newer tap is in flight; its answer wins
        setEntries(list);
        setSaved(list);
        setError(undefined);
      } catch (e) {
        if (seq !== writeSeq.current) return;
        setError((e as Error).message);
        // Put back what the server really has.
        try {
          const list = await api.watchlist();
          if (seq === writeSeq.current) {
            setEntries(list);
            setSaved(list);
          }
        } catch {
          setEntries(current);
        }
      }
    },
    [api, local, setEntries],
  );

  // Another tab (guest list) changed: pick it up. (Browsers only: React Native has no window events.)
  useEffect(() => {
    if (!local || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const onStorage = () => {
      const list = local.load();
      setEntries(list);
      setSaved(list);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [local, setEntries]);

  const revision = useMemo(() => saved.map(playerKey).join(","), [saved]);

  const loadFeed = useCallback(
    () => (local ? (saved.length ? api.publicFeed(saved) : Promise.resolve([])) : api.feed()),
    [api, local, saved],
  );
  const loadTimeline = useCallback(
    () => (local ? (saved.length ? api.publicTimeline(saved) : Promise.resolve([])) : api.timeline()),
    [api, local, saved],
  );

  const loadToday = useCallback(
    (window?: { from: string; to: string }) =>
      local ? (saved.length ? api.publicToday(saved, window) : Promise.resolve([])) : api.today(window),
    [api, local, saved],
  );

  const loadSchedule = useCallback(
    () => (local ? (saved.length ? api.publicSchedule(saved) : Promise.resolve([])) : api.schedule()),
    [api, local, saved],
  );

  const value = useMemo<WatchlistValue>(
    () => ({ mode: local ? "local" : "account", entries, revision, ready, error, isFollowing, toggle, refresh, loadFeed, loadTimeline, loadToday, loadSchedule }),
    [local, entries, revision, ready, error, isFollowing, toggle, refresh, loadFeed, loadTimeline, loadToday, loadSchedule],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWatchlist(): WatchlistValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWatchlist must be used inside <WatchlistProvider>");
  return v;
}
