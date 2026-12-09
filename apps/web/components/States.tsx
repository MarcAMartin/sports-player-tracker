"use client";

import { PageSkeleton, type SkeletonShape } from "./PageSkeleton";


/** A page loading: the logo animation with skeleton cards under it. `label` is for screen readers. */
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

/** The logo's stat line (same points as Logo.tsx), walked by the loader's dot. */
const LOADER_LINE = "M391 1366L752 1009L1026 1201L1563 655";

/**
 * First-load animation: the StatLine logo's line, with its dot climbing from the bottom to the top,
 * red turning green on the way, and the line filling in behind it (same as the app's LogoLoader).
 */
export function LogoLoader({ inline = false }: { inline?: boolean }) {
  const ease = "0.65 0 0.35 1;0 0 1 1";
  return (
    <div className={`logo-loader${inline ? " inline" : ""}`} role="progressbar" aria-label="Loading">
      <svg viewBox="196 358 1663 1203" aria-hidden>
        <path d={LOADER_LINE} className="logo-loader-track" />
        <path d={LOADER_LINE} className="logo-loader-line" pathLength={100} strokeDasharray="100 100">
          <animate attributeName="stroke-dashoffset" values="100;0;0" keyTimes="0;0.8;1" calcMode="spline" keySplines={ease} dur="1.75s" repeatCount="indefinite" />
        </path>
        <circle r="187">
          <animateMotion path={LOADER_LINE} keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="spline" keySplines={ease} dur="1.75s" repeatCount="indefinite" />
          <animate attributeName="fill" values="#FF4D4D;#F5B93B;#34D399;#34D399" keyTimes="0;0.4;0.8;1" dur="1.75s" repeatCount="indefinite" />
        </circle>
      </svg>
    </div>
  );
}
