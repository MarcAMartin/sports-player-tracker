"use client";

import { useState } from "react";
import { darkLogo, initials, teamColor } from "@player-radar/shared";
import { useTheme } from "@/lib/use-theme";

interface Props {
  name: string;
  src?: string;
  color?: string;
  size?: number;
}

export function Avatar({ name, src, color, size = 56 }: Props) {
  const [failed, setFailed] = useState(false);
  const ring = teamColor(color);
  return (
    <div
      className="avatar"
      style={{ width: size, height: size, borderColor: ring, background: `${ring}22`, fontSize: size * 0.34 }}
    >
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span>{initials(name)}</span>
      )}
    </div>
  );
}

export function TeamLogo({ src, alt, size = 20 }: { src?: string; alt: string; size?: number }) {
  // ESPN's dark-background logo in the dark theme (navy and black logos stay visible), the regular one if it's missing.
  const dark = useTheme() === "dark";
  const [failed, setFailed] = useState(false);
  if (!src) return null;
  // Logos without a dark version (non-ESPN, e.g. Double-A's from MLB) keep their regular one.
  const url = (dark && !failed && darkLogo(src)) || src;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="team-logo" src={url} alt={alt} width={size} height={size} loading="lazy" onError={() => url !== src && setFailed(true)} />
  );
}
