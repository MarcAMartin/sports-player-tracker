import { createApiClient, createSessionHolder } from "@player-radar/shared";
import type { LocalWatchlistStore, SessionStorage } from "@player-radar/shared/react";

/** Same-origin: requests go to this site's /api, which next.config.ts forwards to the server. */
export const API_URL = "";
export const API_LABEL = "this website's /api (forwarded to your Player Radar server)";

/** In-memory session token, kept in sync with localStorage by <AuthProvider>. */
export const session = createSessionHolder();

export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => session.token,
  onUnauthorized: () => session.onExpired(),
});

const KEY = "player-radar.session";

export const browserStorage: SessionStorage = {
  get: async () => (typeof window === "undefined" ? null : window.localStorage.getItem(KEY)),
  set: async (v) => window.localStorage.setItem(KEY, v),
  remove: async () => window.localStorage.removeItem(KEY),
};

const GUEST_KEY = "player-radar.guest-watchlist";

/** A guest's tracked players: kept in this browser, moved into the account on sign-in. */
export const guestWatchlist: LocalWatchlistStore = {
  load: () => {
    if (typeof window === "undefined") return [];
    try {
      const list = JSON.parse(window.localStorage.getItem(GUEST_KEY) ?? "[]");
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  },
  save: (list) => {
    if (list.length) window.localStorage.setItem(GUEST_KEY, JSON.stringify(list));
    else window.localStorage.removeItem(GUEST_KEY);
  },
};
