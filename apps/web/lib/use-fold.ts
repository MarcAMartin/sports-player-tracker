"use client";

import { useSyncExternalStore } from "react";

/** Folding sections on the game page: closed until opened, then remembered (per section) in this browser. */
const EVENT = "statline:fold";
const key = (id: string) => `statline.game.${id}`;

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function setFoldOpen(id: string, open: boolean) {
  try {
    localStorage.setItem(key(id), open ? "open" : "closed");
  } catch {
    // Private mode etc.: it just won't be remembered.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useFoldOpen(id: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key(id)) === "open";
      } catch {
        return false;
      }
    },
    () => false,
  );
}
