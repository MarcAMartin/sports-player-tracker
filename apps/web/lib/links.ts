import type { PlayerRef } from "@player-radar/shared";

export function playerHref(p: PlayerRef): string {
  return `/player/${encodeURIComponent(p.sport)}/${encodeURIComponent(p.league)}/${encodeURIComponent(p.id)}`;
}
