"use client";

import Link from "next/link";
import { leagueLabel, type PlayerSummary } from "@player-radar/shared";
import { playerHref } from "@/lib/links";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";

export function PlayerRow({ player }: { player: PlayerSummary }) {
  return (
    <Link href={playerHref(player)} className="player-row">
      <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={48} />
      <div className="player-row-text">
        <strong>{player.name}</strong>
        <span className="muted">
          {[player.position, player.jersey && `#${player.jersey}`, player.team?.abbreviation ?? player.team?.name, leagueLabel(player.league)]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      <FollowButton player={player} compact />
    </Link>
  );
}
