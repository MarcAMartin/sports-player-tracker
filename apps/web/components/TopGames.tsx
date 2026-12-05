"use client";

import Link from "next/link";
import { useAsync } from "@player-radar/shared/react";
import type { ScoreboardGame } from "@player-radar/shared";
import { api } from "@/lib/api";
import { ScoreCard, ymd } from "./ScoreCard";

/**
 * The day's most watchable games: live ones first, then national TV and ranked college
 * matchups, soonest first. Shown when the viewer isn't tracking anyone yet.
 */
export function topGames(games: ScoreboardGame[], limit = 6): ScoreboardGame[] {
  const score = (g: ScoreboardGame) =>
    (g.state === "in" ? 100 : g.state === "pre" ? 50 : 0) +
    (g.national ? 20 : 0) +
    (["nba", "nfl", "nhl", "mlb", "wnba"].includes(g.league) ? 10 : 0) +
    g.competitors.filter((c) => c.rank).length * 8;
  return [...games].sort((a, b) => score(b) - score(a) || a.date.localeCompare(b.date)).slice(0, limit);
}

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
