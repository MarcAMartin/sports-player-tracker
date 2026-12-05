import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createApiClient, createSessionHolder } from '@player-radar/shared';
import type { SessionStorage } from '@player-radar/shared/react';

const PORT = 4000;

/**
 * In development the Metro bundler's host (Constants.expoConfig.hostUri) is the machine running
 * `expo start` - the same Mac mini that runs the API - so we can find the server with no config.
 */
function resolveApiUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  if (explicit) return explicit;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:${PORT}`;
  return `http://localhost:${PORT}`;
}

export const API_URL = resolveApiUrl();

/** In-memory session token, kept in sync with secure storage by <AuthProvider>. */
export const session = createSessionHolder();

export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => session.token,
  onUnauthorized: () => session.onExpired(),
});

const KEY = 'player-radar.session';

/** Session is kept in the iOS Keychain / Android Keystore (localStorage when running on the web). */
export const secureStorage: SessionStorage =
  Platform.OS === 'web'
    ? {
        get: async () => globalThis.localStorage?.getItem(KEY) ?? null,
        set: async (v) => globalThis.localStorage?.setItem(KEY, v),
        remove: async () => globalThis.localStorage?.removeItem(KEY),
      }
    : {
        get: () => SecureStore.getItemAsync(KEY),
        set: (v) => SecureStore.setItemAsync(KEY, v),
        remove: () => SecureStore.deleteItemAsync(KEY),
      };
