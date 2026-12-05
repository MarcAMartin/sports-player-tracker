"use client";

import { setViewMode, useViewMode } from "@/lib/use-view-mode";

const icon = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Full / Compact card switch shown at the top of Games and Tracker. */
export function ViewToggle() {
  const mode = useViewMode();
  return (
    <div className="view-toggle" role="group" aria-label="Layout">
      <button className={mode === "cards" ? "active" : ""} aria-pressed={mode === "cards"} onClick={() => setViewMode("cards")} title="Full cards">
        <svg {...icon} aria-hidden>
          <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
          <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
        </svg>
        <span>Full</span>
      </button>
      <button className={mode === "list" ? "active" : ""} aria-pressed={mode === "list"} onClick={() => setViewMode("list")} title="Compact cards">
        <svg {...icon} aria-hidden>
          <path d="M8 6h13M8 12h13M8 18h13" />
          <circle cx="3.5" cy="6" r="1" fill="currentColor" />
          <circle cx="3.5" cy="12" r="1" fill="currentColor" />
          <circle cx="3.5" cy="18" r="1" fill="currentColor" />
        </svg>
        <span>Compact</span>
      </button>
    </div>
  );
}
