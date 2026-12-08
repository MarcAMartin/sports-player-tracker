"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { leagueLabel, type PlayerSummary } from "@player-radar/shared";
import { playerHref } from "@/lib/links";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";

/**
 * A player you can open and track. `lead` sits before the photo (a rank), `stat` before the Track button,
 * `detail` on a third line under the name (e.g. the week's stats).
 */
export function PlayerRow({
  player,
  lead,
  stat,
  detail,
  className,
  onOpen,
}: {
  player: PlayerSummary;
  lead?: ReactNode;
  stat?: ReactNode;
  detail?: ReactNode;
  className?: string;
  onOpen?: () => void;
}) {
  return (
    <Link href={playerHref(player)} className={`player-row ${className ?? ""}`} onClick={onOpen}>
      {lead}
      <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={48} />
      <div className="player-row-text">
        <strong>{player.name}</strong>
        <span className="muted">
          {[player.position, player.jersey && `#${player.jersey}`, player.team?.abbreviation ?? player.team?.name, leagueLabel(player.league)]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {detail}
      </div>
      {stat}
      <FollowButton player={player} compact />
    </Link>
  );
}
