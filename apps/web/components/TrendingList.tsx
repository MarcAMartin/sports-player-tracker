"use client";

import Link from "next/link";
import { useState } from "react";
import { teamColor, type PlayerSummary, type TrendingStat } from "@player-radar/shared";
import { useWatchlist } from "@player-radar/shared/react";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { playerHref } from "@/lib/links";

export interface TrendRow {
  player: PlayerSummary;
  /** 0-100. */
  score: number;
  stats: TrendingStat[];
}

/** A squad ranked by trend score: rank, face, key stats, score bar, Track. Top 8 with "Show all". */
export function TrendingList({ rows, color, highlight, empty }: { rows: TrendRow[]; color?: string; highlight?: string; empty?: string }) {
  const { isFollowing } = useWatchlist();
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="muted small sq-empty">{empty ?? "No one has played yet."}</p>;
  const shown = all ? rows : rows.slice(0, 8);
  const bar = teamColor(color);
  return (
    <>
      <ol className="sq-list">
        {shown.map(({ player: p, score, stats }, i) => (
          <li key={p.id} className={`sq-row ${p.id === highlight || isFollowing(p) ? "mine" : ""}`}>
            <span className={`sq-rank ${i < 3 ? "top" : ""}`}>{i + 1}</span>
            <Link href={playerHref(p)} className="sq-who">
              <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={36} />
              <span>
                <strong>
                  {p.shortName ?? p.name} <small className="dim">{p.position ?? ""}</small>
                </strong>
                <small className="muted">{stats.map((x) => `${x.value} ${x.label}`).join(" · ")}</small>
              </span>
            </Link>
            <span className="sq-score">
              <b>{Math.round(score)}</b>
              <span className="sq-bar">
                <span style={{ width: `${Math.max(0, Math.min(100, score))}%`, background: bar }} />
              </span>
            </span>
            <FollowButton player={p} compact />
          </li>
        ))}
      </ol>
      {rows.length > 8 && (
        <button className="btn ghost small" onClick={() => setAll((v) => !v)}>
          {all ? "Show top 8" : `Show all ${rows.length}`}
        </button>
      )}
    </>
  );
}
