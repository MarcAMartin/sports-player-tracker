"use client";

import Link from "next/link";
import { leagueLabel, type PlayerSummary, type ScoreboardGame, type ScoreboardTeam } from "@player-radar/shared";
import { gameHref } from "@/lib/links";
import { Avatar, TeamLogo } from "./Avatar";
import { BetLine } from "./BetLine";

/** Start time in the viewer's time zone, or ESPN's status text once it starts ("Q3 4:28", "Final"). */
export function gameStatus(g: ScoreboardGame): string {
  if (g.state !== "pre") return g.statusText;
  if (/postponed|canceled|cancelled|delayed|tbd/i.test(g.statusText)) return g.statusText;
  return new Date(g.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/**
 * One game on the Games page: away team over home team, scores, status and TV.
 * `tracked` lists the viewer's players on either team.
 */
/** `tag`: what the game is beyond the league, e.g. the college conference ("SEC", "Big Ten vs ACC"). */
export function ScoreCard({ g, tracked = [], showLeague = false, tag }: { g: ScoreboardGame; tracked?: PlayerSummary[]; showLeague?: boolean; tag?: string }) {
  const away = g.competitors.find((c) => c.homeAway === "away") ?? g.competitors[0];
  const home = g.competitors.find((c) => c.homeAway === "home") ?? g.competitors[1];
  return (
    <Link href={gameHref({ sport: g.sport, league: g.league, eventId: g.eventId })} className={`score-card ${g.state}`}>
      <div className="score-meta">
        <span className={`score-status ${g.state}`}>
          {g.state === "in" && <span className="live-dot" aria-hidden />}
          {gameStatus(g)}
        </span>
        <span className="score-tv">
          {tag && <b className="score-conf">{tag}</b>}
          {tag && (showLeague || g.broadcast) ? " · " : ""}
          {[showLeague ? leagueLabel(g.league) : null, g.broadcast].filter(Boolean).join(" · ")}
        </span>
      </div>
      {[away, home].filter(Boolean).map((t) => (
        <TeamLine key={t!.id} t={t!} g={g} />
      ))}
      {g.odds && <BetLine game={{ state: g.state, competitors: g.competitors, odds: g.odds }} />}
      {(g.note || tracked.length > 0) && (
        <div className="score-foot">
          {tracked.length > 0 && (
            <span className="score-tracked">
              {tracked.slice(0, 3).map((p) => (
                <Avatar key={p.id} name={p.name} src={p.headshot} color={p.team?.color} size={20} />
              ))}
              <span>{tracked.length === 1 ? tracked[0].name : `${tracked.length} of your players`}</span>
            </span>
          )}
          {g.note && <span className="muted score-note">{g.note}</span>}
        </div>
      )}
    </Link>
  );
}

function TeamLine({ t, g }: { t: ScoreboardTeam; g: ScoreboardGame }) {
  const lost = g.state === "post" && t.winner === false;
  return (
    <div className={`score-team ${lost ? "lost" : ""}`}>
      <TeamLogo src={t.logo} alt="" size={24} />
      <span className="score-name">
        {t.rank && <small className="score-rank">{t.rank}</small>}
        <strong>{t.shortName ?? t.abbreviation ?? t.name}</strong>
        {t.record && <small className="muted">{t.record}</small>}
      </span>
      {t.score != null && <b className="score-pts">{t.score}</b>}
    </div>
  );
}

/** Live games first, then upcoming by start time, then finals. */
export function sortGames(games: ScoreboardGame[]): ScoreboardGame[] {
  const rank = { in: 0, pre: 1, post: 2 } as const;
  return [...games].sort((a, b) => rank[a.state] - rank[b.state] || a.date.localeCompare(b.date));
}

/** Map of `${league}:${teamId}` to the viewer's players on that team. */
export function trackedByTeam(players: PlayerSummary[]): Map<string, PlayerSummary[]> {
  const map = new Map<string, PlayerSummary[]>();
  for (const p of players) {
    if (!p.team?.id) continue;
    const k = `${p.league}:${p.team.id}`;
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  return map;
}

export function trackedIn(g: ScoreboardGame, byTeam: Map<string, PlayerSummary[]>): PlayerSummary[] {
  return g.competitors.flatMap((c) => byTeam.get(`${g.league}:${c.id}`) ?? []);
}

/** YYYYMMDD for a local date (what the scoreboard endpoint takes). */
export function ymd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}
