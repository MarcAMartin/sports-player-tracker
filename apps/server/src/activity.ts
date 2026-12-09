/**
 * When the app last asked for something. Background work (the Trending warm-up) waits for a quiet moment so it
 * never competes with a person opening a page.
 */
let last = 0;

export function touchActivity() {
  last = Date.now();
}

/** Resolves once no request has come in for `quietMs`, or after `maxWaitMs` at most so the work still finishes. */
export async function whenQuiet(quietMs = 2_000, maxWaitMs = 15_000): Promise<void> {
  const until = Date.now() + maxWaitMs;
  while (Date.now() < until) {
    const left = last + quietMs - Date.now();
    if (left <= 0) return;
    await new Promise((r) => setTimeout(r, Math.min(left, until - Date.now()) + 10));
  }
}
