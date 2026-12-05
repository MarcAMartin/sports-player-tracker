import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Calls `fn` every `ms` while the app is in the foreground, and right away when it comes back
 * from the background (the phone equivalent of the website's visibilitychange refresh).
 */
export function useRefresh(fn: () => void, ms: number | null) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    let state = AppState.currentState;
    const id = ms ? setInterval(() => state === 'active' && latest.current(), ms) : undefined;
    const sub = AppState.addEventListener('change', (next) => {
      if (state !== 'active' && next === 'active') latest.current();
      state = next;
    });
    return () => {
      if (id) clearInterval(id);
      sub.remove();
    };
  }, [ms]);
}
