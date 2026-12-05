import { createApiClient, createSessionHolder } from '@player-radar/shared';
import type { LocalWatchlistStore, SessionStorage } from '@player-radar/shared/react';
import { kv, secure } from './storage';

/**
 * The phone talks to the public API directly (the website goes through its own /api rewrite).
 * Override with EXPO_PUBLIC_API_URL, e.g. http://192.168.1.20:4010 for a local server.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://api.mystatlineapi.com';

/** In-memory session token, kept in sync with secure storage by <AuthProvider>. */
export const session = createSessionHolder();

export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => session.token,
  onUnauthorized: () => session.onExpired(),
});

const SESSION_KEY = 'player-radar.session';

export const sessionStorage: SessionStorage = {
  get: () => secure.get(SESSION_KEY),
  set: (v) => secure.set(SESSION_KEY, v),
  remove: () => secure.remove(SESSION_KEY),
};

const GUEST_KEY = 'player-radar.guest-watchlist';

/** A guest's tracked players: kept on this phone, moved into the account on sign-in. */
export const guestWatchlist: LocalWatchlistStore = {
  load: () => {
    try {
      const list = JSON.parse(kv.get(GUEST_KEY) ?? '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  },
  save: (list) => {
    if (list.length) kv.set(GUEST_KEY, JSON.stringify(list));
    else kv.remove(GUEST_KEY);
  },
};

/** Removes everything StatLine keeps on this phone (after an account is deleted). */
export async function clearDeviceData(): Promise<void> {
  try {
    for (const key of kv.keys()) {
      if (key.startsWith('statline.') || key.startsWith('player-radar.')) kv.remove(key);
    }
  } catch {}
  await secure.remove(SESSION_KEY).catch(() => {});
  session.token = null;
}
