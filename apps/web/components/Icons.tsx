/** Small inline icons (stroke = currentColor) so they follow the active tab colour. */
const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function TimelineIcon() {
  return (
    <svg {...base} aria-hidden>
      <path d="M6 3v18" />
      <circle cx="6" cy="7" r="2" fill="currentColor" />
      <circle cx="6" cy="17" r="2" fill="currentColor" />
      <path d="M11 7h9M11 17h9M11 12h6" />
    </svg>
  );
}

/** A scoreboard: two rows with scores (the Games tab). */
export function ScoreboardIcon() {
  return (
    <svg {...base} aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M3 12h18M7 8h5M7 16h5" />
      <path d="M16 7.5v1.5M16 15v1.5" />
    </svg>
  );
}

export function RadarIcon() {
  return (
    <svg {...base} aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.5" opacity=".6" />
      <path d="M12 12 18.4 5.6" />
      <circle cx="16" cy="9" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function GearIcon() {
  return (
    <svg {...base} aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}
