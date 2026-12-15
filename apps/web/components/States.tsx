"use client";

import { WrittenWordmark } from "@/components/WrittenWordmark";
import { PageSkeleton, type SkeletonShape } from "./PageSkeleton";

/** A page loading: the signed "StatLine" with skeleton cards under it. `label` is for screen readers. */
export function Spinner({ label = "Loading", shape = "list" }: { label?: string; shape?: SkeletonShape }) {
  return (
    <div className="page-loading" role="status" aria-label={label}>
      <PageSkeleton shape={shape} />
      {/* Centred in the window, over the faint skeleton cards. */}
      <LogoLoader />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error | string; onRetry?: () => void }) {
  const message = typeof error === "string" ? error : error.message;
  const offline = message.includes("reach the StatLine server");
  return (
    <div className="state error">
      <strong>{offline ? "StatLine is unavailable" : "Something went wrong"}</strong>
      <p>{offline ? "We couldn't load this right now. Please try again in a moment." : message}</p>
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

/**
 * Loading animation: "StatLine" signed with a pen in the card's orange, tilted up to the right,
 * centred in the content view; it signs, holds, fades and signs again until the page is ready.
 */
export function LogoLoader({ inline = false }: { inline?: boolean }) {
  return (
    <div className={`logo-loader${inline ? " inline" : ""}`} role="progressbar" aria-label="Loading">
      <WrittenWordmark height={80} write={1.8} cycle={3} />
    </div>
  );
}
