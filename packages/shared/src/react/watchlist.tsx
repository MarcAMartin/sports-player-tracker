import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { playerKey, type ApiClient } from "../client";
import type { PlayerSummary, WatchlistEntry } from "../types";

interface WatchlistValue {
  entries: WatchlistEntry[];
  ready: boolean;
  error?: string;
  isFollowing: (p: { id: string; league: string }) => boolean;
  toggle: (p: PlayerSummary) => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<WatchlistValue | null>(null);

/** Watchlist lives on the server so it follows you to every browser and device. */
export function WatchlistProvider({ api, children }: { api: ApiClient; children: ReactNode }) {
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    try {
      setEntries(await api.watchlist());
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReady(true);
    }
  }, [api]);

  useEffect(() => {
    let live = true;
    api
      .watchlist()
      .then((list) => live && (setEntries(list), setError(undefined)))
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [api]);

  const keys = useMemo(() => new Set(entries.map(playerKey)), [entries]);
  const isFollowing = useCallback((p: { id: string; league: string }) => keys.has(`${p.league}:${p.id}`), [keys]);

  const toggle = useCallback(
    async (p: PlayerSummary) => {
      const following = keys.has(playerKey(p));
      const previous = entries;
      // Optimistic update; roll back if the server says no.
      setEntries(
        following
          ? entries.filter((e) => playerKey(e) !== playerKey(p))
          : [{ ...p, addedAt: new Date().toISOString() }, ...entries],
      );
      try {
        setEntries(following ? await api.unfollow(p) : await api.follow(p));
      } catch (e) {
        setEntries(previous);
        setError((e as Error).message);
      }
    },
    [api, entries, keys],
  );

  const value = useMemo(
    () => ({ entries, ready, error, isFollowing, toggle, refresh }),
    [entries, ready, error, isFollowing, toggle, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWatchlist(): WatchlistValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWatchlist must be used inside <WatchlistProvider>");
  return v;
}
