"use client";

import { useCallback, useEffect, useState } from "react";

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

interface Settled<T> {
  key: string;
  data?: T;
  error?: Error;
}

/**
 * Minimal data-fetching hook. Re-runs when `deps` change and ignores stale responses.
 * On `reload()` (or always, with `keepPrevious`) the previous data stays visible until the new response arrives.
 */
export function useAsync<T>(
  fn: () => Promise<T>,
  deps: unknown[],
  { keepPrevious = false }: { keepPrevious?: boolean } = {},
): AsyncState<T> {
  const base = JSON.stringify(deps);
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled<T>>({ key: "" });
  const key = `${base}#${tick}`;

  useEffect(() => {
    let live = true;
    fn().then(
      (data) => live && setSettled({ key, data }),
      (error: Error) =>
        live && setSettled((s) => ({ key, error, data: keepPrevious || s.key.startsWith(`${base}#`) ? s.data : undefined })),
    );
    return () => {
      live = false;
    };
    // `fn` is intentionally excluded: callers pass inline closures, `deps` says when to re-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const sameQuery = keepPrevious || settled.key.startsWith(`${base}#`);
  return {
    data: sameQuery ? settled.data : undefined,
    error: settled.key === key ? settled.error : undefined,
    loading: settled.key !== key,
    reload,
  };
}
