"use client";

import Link from "next/link";
import { timeAgo, type InjuryItem } from "@player-radar/shared";
import { playerHref } from "@/lib/links";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";

/** A league's latest injury reports in one horizontally scrolling row. */
export function InjuryStrip({ items }: { items: InjuryItem[] }) {
  if (!items.length) return null;
  return (
    <div className="news-strip" role="list" aria-label="Injury report">
      {items.map(({ id, player, injury }) => {
        const where = [injury.side, injury.type].filter(Boolean).join(" ");
        return (
          <Link key={id} role="listitem" href={playerHref(player)} className={`news-card inj-card ${injury.severity}`}>
            <Avatar name={player.name} src={player.headshot} size={44} />
            <span className="news-text">
              <span className="inj-head">
                <strong className="inj-name">{player.shortName ?? player.name}</strong>
                <span className="inj-status">{injury.status}</span>
              </span>
              <span className="news-tag">
                {[player.team?.abbreviation, player.position, where].filter(Boolean).join(" · ")}
                {injury.date ? ` · ${timeAgo(injury.date)}` : ""}
              </span>
              {injury.note && <span className="inj-note">{injury.note}</span>}
            </span>
            <FollowButton player={player} compact />
          </Link>
        );
      })}
    </div>
  );
}
