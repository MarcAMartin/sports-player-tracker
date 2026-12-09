"use client";

import { useEffect, useState } from "react";

const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 5 ? "just now" : s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ago`;
};
const every = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)}s` : `${Math.round(ms / 60_000)} min`);

/**
 * "Auto-refreshing every 20s · Updated 8s ago · Refresh": a small line so it's clear, while a game
 * is on, that the stats keep themselves current. Shows "Refreshing…" while a request runs.
 */
export function RefreshNote({
  interval,
  updatedAt,
  loading,
  onRefresh,
}: {
  interval: number | null;
  updatedAt?: number;
  loading?: boolean;
  onRefresh?: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!interval && !updatedAt) return null;
  return (
    <p className={`refresh-note${loading ? " is-loading" : ""}${interval ? " is-auto" : ""}`}>
      <i aria-hidden />
      <span>
        {loading ? "Refreshing…" : interval ? `Auto-refreshing every ${every(interval)}` : "Not auto-refreshing"}
        {updatedAt && !loading ? ` · Updated ${ago(now - updatedAt)}` : ""}
      </span>
      {onRefresh && !loading && (
        <button type="button" className="refresh-note-btn" onClick={onRefresh}>
          Refresh
        </button>
      )}
    </p>
  );
}
