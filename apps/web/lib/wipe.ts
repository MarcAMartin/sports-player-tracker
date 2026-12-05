"use client";

/**
 * Removes everything StatLine keeps in this browser: the session, the guest list, preferences,
 * alert state, Cache Storage and the service worker. Used after an account is deleted.
 */
export async function clearSiteData(): Promise<void> {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("statline.") || key.startsWith("player-radar.")) localStorage.removeItem(key);
    }
  } catch {}
  try {
    sessionStorage.clear();
  } catch {}
  try {
    if ("caches" in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  } catch {}
  try {
    if ("serviceWorker" in navigator) await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()));
  } catch {}
}
