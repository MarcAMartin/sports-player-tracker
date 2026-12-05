"use client";

import { useSyncExternalStore } from "react";
import { THEME_EVENT, getTheme, type Theme } from "./theme";

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  return () => window.removeEventListener(THEME_EVENT, onChange);
}

/** The current theme; the server (and first render) always sees the default, dark. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, () => "dark");
}
