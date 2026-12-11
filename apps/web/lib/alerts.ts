"use client";

import { useSyncExternalStore } from "react";
import type { TodayGame } from "@player-radar/shared";

// ---------------------------------------------------------------- the on/off setting

const KEY = "statline.alerts";
/** Fired when alerts are switched (and again once the notification permission is answered). */
export const ALERTS_EVENT = "statline:alerts";
const EVENT = ALERTS_EVENT;

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** Whether scoring alerts are on in this browser (off until the viewer turns them on). */
export function useAlertsEnabled(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/**
 * Turns alerts on or off. Turning on asks for notification permission (and registers the
 * service worker phones need). Alerts still show inside the page if permission is refused.
 */
export async function setAlertsEnabled(on: boolean): Promise<NotificationPermission | "unsupported"> {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
  window.dispatchEvent(new Event(EVENT));
  if (!on) return notificationsSupported() ? Notification.permission : "unsupported";
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission === "default") {
    const answer = await Notification.requestPermission();
    window.dispatchEvent(new Event(EVENT));
    return answer;
  }
  return Notification.permission;
}

// ---------------------------------------------------------------- what counts as "scoring"

/** Running counts of scoring plays in one game, e.g. { "Passing TD": 2, "PTS 20+": 1 }. */
export type ScoreCounts = Record<string, number>;

const num = (v: string | undefined) => {
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** Pulls the alert-worthy numbers out of a game's stat lines, by sport. */
export function scoringCounts(g: TodayGame): ScoreCounts {
  const out: ScoreCounts = {};
  const sport = g.player.sport;
  for (const line of g.stats) {
    const cat = (line.category ?? "").toLowerCase();
    const get = (label: string) => num(line.values[line.labels.indexOf(label)]);
    if (sport === "football") {
      const name = cat === "passing" ? "Passing TD" : cat === "rushing" ? "Rushing TD" : cat === "receiving" ? "Receiving TD" : cat.endsWith("returns") ? "Return TD" : cat === "interceptions" ? "Defensive TD" : null;
      if (name && line.labels.includes("TD")) out[name] = (out[name] ?? 0) + get("TD");
    } else if (sport === "baseball") {
      if (line.labels.includes("HR") && line.labels.includes("AB")) out["Home run"] = get("HR");
    } else if (sport === "hockey" || sport === "soccer") {
      if (line.labels.includes("G")) out["Goal"] = (out["Goal"] ?? 0) + get("G");
    } else if (sport === "basketball") {
      // Points milestones rather than every basket.
      const pts = get("PTS");
      for (const m of [20, 30, 40, 50]) if (pts >= m) out[`${m}-point game`] = 1;
    }
  }
  return out;
}

/** The new scoring plays between two snapshots of the same game. */
export function newScores(before: ScoreCounts, after: ScoreCounts): { what: string; count: number }[] {
  return Object.entries(after)
    .filter(([k, v]) => v > (before[k] ?? 0))
    .map(([what, count]) => ({ what, count }));
}
