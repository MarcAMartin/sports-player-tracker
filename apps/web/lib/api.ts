import { createApiClient, createSessionHolder } from "@player-radar/shared";
import type { SessionStorage } from "@player-radar/shared/react";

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
