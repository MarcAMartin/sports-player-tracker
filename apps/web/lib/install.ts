"use client";

import { useSyncExternalStore } from "react";

/** Chrome / Edge / Samsung hand us this event when the site can be installed. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallPlatform = "ios" | "android" | "other";

export interface InstallState {
  /** True when the browser's own install dialog is available (Android Chrome, desktop Chrome/Edge). */
  canPrompt: boolean;
  /** Already running from the home screen. */
  standalone: boolean;
  platform: InstallPlatform;
  /** The one-time banner was closed. */
  dismissed: boolean;
}

const DISMISSED_KEY = "statline.install.dismissed";
const SERVER: InstallState = { canPrompt: false, standalone: false, platform: "other", dismissed: true };

let deferred: InstallPromptEvent | null = null;
let snapshot: InstallState = SERVER;
const listeners = new Set<() => void>();

function platform(): InstallPlatform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "other";
}

function standalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

function dismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function refresh() {
  snapshot = { canPrompt: !!deferred, standalone: standalone(), platform: platform(), dismissed: dismissed() };
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  // Listen as early as possible: the event fires once, soon after load.
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    refresh();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    dismissInstall();
  });
  // Chrome only offers install for sites with a service worker.
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  refresh();
}

export function useInstall(): InstallState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
    () => SERVER,
  );
}

/** Hides the home-screen banner for good (Settings still offers it). */
export function dismissInstall() {
  try {
    localStorage.setItem(DISMISSED_KEY, "1");
  } catch {}
  refresh();
}

/** Opens the browser's install dialog. Returns false when there isn't one (show instructions instead). */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null; // each event can only be used once
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === "accepted") dismissInstall();
  else refresh();
  return true;
}

/** How to add the site by hand when the browser has no install dialog. */
export function installSteps(p: InstallPlatform): string {
  if (p === "ios") return "Tap the Share button (in Safari it may be under •••), then choose “Add to Home Screen”.";
  if (p === "android") return "Open your browser menu (⋮), then tap “Add to Home screen” or “Install app”.";
  return "In Chrome or Edge, use the install icon in the address bar. On a phone, open StatLine in your browser and add it to your home screen.";
}
