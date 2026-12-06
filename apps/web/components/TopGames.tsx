"use client";

import Link from "next/link";
import { useAsync } from "@player-radar/shared/react";
import { topGames } from "@player-radar/shared";
import { api } from "@/lib/api";
import { ScoreCard, ymd } from "./ScoreCard";

/** Shown on Player Watch while the viewer isn't tracking anyone yet. */
export function TopGames() {
  const board = useAsync(() => api.scoreboard(ymd(new Date())), []);
  const top = topGames(board.data ?? []);
  if (board.error || (board.data && top.length === 0)) return null;
  return (
    <section className="tl-section top-games">
      <div className="top-games-head">
        <h2 className="tl-section-title">Top games today</h2>
        <Link href="/games" className="small">
          All games →
        </Link>
      </div>
      {!board.data ? (
        <p className="muted small">Loading today&apos;s games…</p>
      ) : (
        <div className="score-grid">
          {top.map((g) => (
            <ScoreCard key={g.id} g={g} showLeague />
          ))}
        </div>
      )}
    </section>
  );
}
