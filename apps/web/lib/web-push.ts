"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAuth, useWatchlist } from "@player-radar/shared/react";
import { activeFollowedGames } from "@player-radar/shared";
import { api } from "./api";
import { ALERTS_EVENT, useAlertsEnabled } from "./alerts";
import { useFollowedTeams } from "./followed-teams";
import { useFollowedGames } from "./followed-games";

let active = false;

/**
 * True once this browser is subscribed to website push: the server then sends every alert, even
 * with StatLine closed, so the open tab skips its own system notifications (no doubles).
 */
export const webPushActive = () => active;

export function webPushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

const readPermission = () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);

function subscribePermission(onChange: () => void) {
  window.addEventListener(ALERTS_EVENT, onChange);
  window.addEventListener("focus", onChange);
  return () => {
    window.removeEventListener(ALERTS_EVENT, onChange);
    window.removeEventListener("focus", onChange);
  };
}

/** Notification permission, re-read when alerts are switched and when the tab regains focus. */
function usePermission() {
  return useSyncExternalStore(subscribePermission, readPermission, () => "default");
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a || a.byteLength !== b.length) return false;
  const x = new Uint8Array(a);
  return x.every((v, i) => v === b[i]);
};

/**
 * Website push: while alerts are on and notifications are allowed, subscribes this browser and
 * registers it with the server (with a guest's tracked players and the followed teams and games), again
 * whenever those change. Turning alerts off unsubscribes. Browsers without Web Push (iOS Safari
 * outside a home-screen app) keep the alerts that show while a tab is open.
 */
export function useWebPush() {
  const enabled = useAlertsEnabled();
  const permission = usePermission();
  const { status } = useAuth();
  const { entries } = useWatchlist();
  const teams = useFollowedTeams();
  const games = useFollowedGames();
  const signedIn = status === "signedIn";
  const playersKey = signedIn ? "" : JSON.stringify(entries.map((p) => [p.league, p.id]));
  const teamsKey = teams.map((t) => `${t.league}:${t.id}`).join(",");
  const gamesKey = games.map((g) => `${g.league}:${g.eventId}`).join(",");

  useEffect(() => {
    if (!webPushSupported()) return;
    let cancelled = false;
    (async () => {
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      const existing = await reg.pushManager.getSubscription();
      if (!enabled || permission !== "granted") {
        active = false;
        if (existing) {
          await api.unregisterWebPush(existing.endpoint).catch(() => {});
          await existing.unsubscribe().catch(() => {});
        }
        return;
      }
      const { key } = await api.webPushKey();
      if (cancelled) return;
      if (!key) {
        active = false;
        return;
      }
      const server = keyBytes(key);
      let sub = existing;
      // A subscription made with another server key can't receive our pushes.
      if (sub && !sameKey(sub.options.applicationServerKey, server)) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
      if (!sub) {
        await navigator.serviceWorker.ready;
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: server });
      }
      if (cancelled) return;
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await api.registerWebPush({ subscription: json, players: signedIn ? [] : entries, teams, games: activeFollowedGames(games) });
      active = true;
    })().catch((e) => {
      active = false;
      console.warn("Website push registration failed:", (e as Error).message);
    });
    return () => {
      cancelled = true;
    };
    // entries/teams/games are captured through playersKey/teamsKey/gamesKey so equal lists don't re-register.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, permission, signedIn, playersKey, teamsKey, gamesKey]);
}
