import { useCallback, useEffect, useRef, useState } from "react";

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
  /** Like `reload`, but resolves once the new response (or error) is in: for pull to refresh. */
  refresh: () => Promise<void>;
  /** When the last response arrived (ms since epoch). */
  updatedAt: number | undefined;
}

interface Settled<T> {
  key: string;
  data?: T;
  error?: Error;
  at?: number;
}

/**
 * Minimal data-fetching hook. Re-runs when `deps` change and ignores stale responses.
 * On `reload()` (or always, with `keepPrevious`) the previous data stays visible until the new response arrives.
 * `initial` (e.g. data a server page already fetched) shows at once for the first deps and is then refreshed in the background.
 */
export function useAsync<T>(
  fn: () => Promise<T>,
  deps: unknown[],
  { keepPrevious = false, initial }: { keepPrevious?: boolean; initial?: T } = {},
): AsyncState<T> {
  const base = JSON.stringify(deps);
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled<T>>(() => (initial === undefined ? { key: "" } : { key: `${base}#0`, data: initial }));
  const key = `${base}#${tick}`;
  const waiters = useRef<(() => void)[]>([]);

  useEffect(() => {
    let live = true;
    const done = () => {
      for (const w of waiters.current.splice(0)) w();
    };
    fn().then(
      (data) => {
        if (!live) return;
        setSettled({ key, data, at: Date.now() });
        done();
      },
      (error: Error) => {
        if (!live) return;
        setSettled((s) => ({ key, error, at: s.at, data: keepPrevious || s.key.startsWith(`${base}#`) ? s.data : undefined }));
        done();
      },
    );
    return () => {
      live = false;
    };
    // `fn` is intentionally excluded: callers pass inline closures, `deps` says when to re-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const refresh = useCallback(
    () =>
      new Promise<void>((resolve) => {
        waiters.current.push(resolve);
        setTick((t) => t + 1);
      }),
    [],
  );
  const sameQuery = keepPrevious || settled.key.startsWith(`${base}#`);
  return {
    data: sameQuery ? settled.data : undefined,
    error: settled.key === key ? settled.error : undefined,
    loading: settled.key !== key,
    reload,
    refresh,
    updatedAt: sameQuery ? settled.at : undefined,
  };
}
