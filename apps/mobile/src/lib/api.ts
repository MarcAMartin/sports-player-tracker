import Constants from 'expo-constants';
import { createApiClient } from '@player-radar/shared';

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

export const api = createApiClient({
  baseUrl: API_URL,
  token: process.env.EXPO_PUBLIC_API_TOKEN || undefined,
});
