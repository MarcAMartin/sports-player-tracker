import { useSyncExternalStore } from 'react';
import { kv } from './storage';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

function read(key: string): string | null {
  try {
    return kv.get(key);
  } catch {
    return null;
  }
}

export function setPref(key: string, value: string) {
  try {
    kv.set(key, value);
  } catch {}
  listeners.forEach((fn) => fn());
}

/** A small remembered setting (string), re-rendering every user when it changes. */
export function usePref<T extends string>(key: string, fallback: T, allowed?: readonly T[]): T {
  const raw = useSyncExternalStore(subscribe, () => read(key));
  if (raw == null) return fallback;
  if (allowed && !allowed.includes(raw as T)) return fallback;
  return raw as T;
}

/** Compact rows (default) or full cards on Player Watch and Tracker. */
export type ViewMode = 'list' | 'cards';
export const VIEW_KEY = 'statline.view';
export const useViewMode = () => usePref<ViewMode>(VIEW_KEY, 'list', ['list', 'cards']);

/** Settings → Tabs: 'off' hides the Games tab (on by default). */
export const GAMES_TAB_KEY = 'statline.tabs.games';
