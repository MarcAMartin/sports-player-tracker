import { createApiClient, createSessionHolder } from "@player-radar/shared";
import type { SessionStorage } from "@player-radar/shared/react";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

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
