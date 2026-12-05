"use client";

import { useSyncExternalStore } from "react";

/** How player cards are laid out on Games and Tracker: big cards, or one slim row per player. */
export type ViewMode = "cards" | "list";

const KEY = "statline.view";
const EVENT = "statline:view";

function read(): ViewMode {
  try {
    return localStorage.getItem(KEY) === "cards" ? "cards" : "list";
  } catch {
    return "list";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // another tab changed it
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function setViewMode(mode: ViewMode) {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // Private mode etc.: it just won't be remembered.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** One choice for both pages, remembered in this browser. Compact ("list") is the default. */
export function useViewMode(): ViewMode {
  return useSyncExternalStore(subscribe, read, () => "list");
}
