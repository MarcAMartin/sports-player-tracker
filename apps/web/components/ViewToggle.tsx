"use client";

import { setViewMode, useViewMode } from "@/lib/use-view-mode";

/** One horizontal line for Compact, three for Full (same as the app). */
function Lines({ count }: { count: 1 | 3 }) {
  const ys = count === 1 ? [12] : [6, 12, 18];
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d={ys.map((y) => `M5 ${y}h14`).join("")} />
    </svg>
  );
}

/** Compact / Full card switch (remembered in this browser), as icons: one line vs three. Desktop only: phones always get Compact. */
export function ViewToggle() {
  const mode = useViewMode();
  return (
    <div className="view-toggle desktop-only" role="group" aria-label="Layout">
      <button className={mode === "list" ? "active" : ""} aria-pressed={mode === "list"} onClick={() => setViewMode("list")} title="Compact" aria-label="Compact">
        <Lines count={1} />
      </button>
      <button className={mode === "cards" ? "active" : ""} aria-pressed={mode === "cards"} onClick={() => setViewMode("cards")} title="Full" aria-label="Full">
        <Lines count={3} />
      </button>
    </div>
  );
}
