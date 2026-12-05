import { useEffect, useState } from 'react';
import type { ApiClient } from '../client';
import type { PlayerSummary } from '../types';

export interface PlayerSearchState {
  results: PlayerSummary[];
  loading: boolean;
  error: Error | undefined;
  /** The query the current results belong to. */
  query: string;
}

/**
 * Autocomplete search: debounces keystrokes, cancels in-flight requests when the query changes
 * and keeps showing the previous suggestions until the new ones arrive (no flicker while typing).
 */
export function usePlayerSearch(api: ApiClient, input: string, league?: string, debounceMs = 180): PlayerSearchState {
  const q = input.trim();
  const [state, setState] = useState<PlayerSearchState>({ results: [], loading: false, error: undefined, query: '' });

  useEffect(() => {
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setState((s) => ({ ...s, loading: true }));
      api
        .search(q, league || undefined, controller.signal)
        .then((results) => setState({ results, loading: false, error: undefined, query: q }))
        .catch((error: Error) => {
          if (!controller.signal.aborted) setState((s) => ({ ...s, loading: false, error }));
        });
    }, debounceMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, q, league, debounceMs]);

  if (q.length < 2) return { results: [], loading: false, error: undefined, query: q };
  return state;
}
