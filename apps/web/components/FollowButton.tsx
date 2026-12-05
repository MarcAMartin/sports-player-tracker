"use client";

import type { PlayerSummary } from "@player-radar/shared";
import { useWatchlist } from "@player-radar/shared/react";

export function FollowButton({
  player,
  compact = false,
  onToggled,
}: {
  player: PlayerSummary;
  compact?: boolean;
  /** Called after a tap, with true when the player was just added. */
  onToggled?: (nowFollowing: boolean) => void;
}) {
  const { isFollowing, toggle } = useWatchlist();
  const following = isFollowing(player);
  return (
    <button
      type="button"
      className={`follow-btn ${following ? "is-following" : ""} ${compact ? "compact" : ""}`}
      aria-pressed={following}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(player);
        onToggled?.(!following);
      }}
    >
      {following ? (compact ? "✓" : "✓ On radar") : compact ? "+" : "+ Track"}
    </button>
  );
}
