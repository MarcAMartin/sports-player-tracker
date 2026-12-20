import { orderLeagues } from '@player-radar/shared';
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

/** Settings → Card Scanner: 'on' moves the scanner from the Tracker header into the tab bar (off by default). */
export const SCANNER_TAB_KEY = 'statline.tabs.scanner';
export const useScannerTab = () => usePref(SCANNER_TAB_KEY, 'off', ['on', 'off']) === 'on';

/** Games → cog: leagues hidden on the Games tab, as comma-separated league keys ('' = all shown). */
export const HIDDEN_LEAGUES_KEY = 'statline.hiddenLeagues';
export const parseHiddenLeagues = (raw: string) => (raw ? raw.split(',').filter(Boolean) : []);
export const setHiddenLeagues = (keys: string[]) => setPref(HIDDEN_LEAGUES_KEY, [...new Set(keys)].join(','));

/** Games → cog: the viewer's league order, comma-separated league keys ('' = the default order). */
export const LEAGUE_ORDER_KEY = 'statline.leagueOrder';
/** Save the league order; the default order is stored as '' so Reset has nothing to undo. */
export const setLeagueOrder = (keys: string[]) =>
  setPref(LEAGUE_ORDER_KEY, keys.join(',') === orderLeagues().map((l) => l.key).join(',') ? '' : keys.join(','));
