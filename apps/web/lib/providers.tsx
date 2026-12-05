"use client";

import type { ReactNode } from "react";
import { WatchlistProvider } from "@player-radar/shared/react";
import { api } from "./api";

export function Providers({ children }: { children: ReactNode }) {
  return <WatchlistProvider api={api}>{children}</WatchlistProvider>;
}
