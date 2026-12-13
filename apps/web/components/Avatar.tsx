"use client";

import { initials, teamColor } from "@player-radar/shared";

interface Props {
  name: string;
  /** Ignored: the app is text-only (no player photos). Kept so callers don't change. */
  src?: string;
  color?: string;
  size?: number;
}

/** A player's initials in a ring of their team colour. No photos: the app shows no player images. */
export function Avatar({ name, color, size = 56 }: Props) {
  const ring = teamColor(color);
  return (
    <div
      className="avatar"
      style={{ width: size, height: size, borderColor: ring, background: `${ring}22`, fontSize: size * 0.34 }}
      aria-label={name}
    >
      <span>{initials(name)}</span>
    </div>
  );
}

/** Team logos are no longer shown (text only, no branded images); the team's name or abbreviation sits beside it. */
export function TeamLogo(_props: { src?: string; alt: string; size?: number }) {
  return null;
}
