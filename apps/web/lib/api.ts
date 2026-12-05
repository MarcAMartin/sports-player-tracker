import { createApiClient } from "@player-radar/shared";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export const api = createApiClient({
  baseUrl: API_URL,
  token: process.env.NEXT_PUBLIC_API_TOKEN || undefined,
});
