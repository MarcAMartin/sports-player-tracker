"use client";

import { API_URL } from "@/lib/api";

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="state" role="status">
      <div className="radar-spinner" aria-hidden />
      <span>{label}…</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error | string; onRetry?: () => void }) {
  const message = typeof error === "string" ? error : error.message;
  const offline = message.includes("reach the Player Radar server");
  return (
    <div className="state error">
      <strong>{offline ? "Server offline" : "Something went wrong"}</strong>
      <p>{message}</p>
      {offline && (
        <p className="muted">
          Start it on your Mac mini with <code>npm run server</code> (expected at <code>{API_URL}</code>).
        </p>
      )}
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="state empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card skeleton" />
      ))}
    </div>
  );
}
