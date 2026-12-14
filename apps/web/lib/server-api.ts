import { createApiClient } from "@player-radar/shared";

/**
 * The StatLine API as seen from the website's server (the same server next.config.ts forwards /api to).
 * Used to put a page's content into its HTML, so visitors and search/ad crawlers see it without running scripts.
 * Short timeout: if the API is slow the page still loads and fetches in the browser as before.
 */
export const serverApi = createApiClient({
  baseUrl: (process.env.API_URL || "http://localhost:4000").replace(/\/+$/, ""),
  getToken: () => null,
  timeoutMs: 4_000,
  fetchImpl: (input, init) => fetch(input, { ...init, next: { revalidate: 60 } }),
});

/** Resolves to undefined instead of throwing, so a failed server fetch just falls back to the browser. */
export function soft<T>(p: Promise<T>): Promise<T | undefined> {
  return p.catch(() => undefined);
}
