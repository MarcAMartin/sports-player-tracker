"use client";

import { useState } from "react";
import {
  fieldPosition,
  isPlayerScore,
  periodName,
  teamColor,
  type BoxScore,
  type PlayerSummary,
  type ScoringPlay,
} from "@player-radar/shared";
import { TeamLogo } from "./Avatar";

const ZONE = 9; // end zone width, % of the whole field
const x = (yd: number) => `${ZONE + (yd / 100) * (100 - 2 * ZONE)}%`;

/** Live football: down & distance, a field with the ball and the line to gain, and the last play. */
export function FieldSituation({ g }: { g: BoxScore }) {
  const sit = g.situation;
  if (!sit) return null;
  const [away, home] = g.teams;
  const offense = g.teams.find((t) => t.team.id === sit.possession);
  const pos = fieldPosition(g);
  return (
    <section className={`card field-card ${sit.isRedZone ? "red-zone" : ""}`}>
      <div className="field-head">
        <h2 className="section-title">
          <span className="live-dot" /> On the field
        </h2>
        {sit.isRedZone && <span className="red-zone-badge">Red zone</span>}
      </div>
      <div className="field-down">
        {offense && <TeamLogo src={offense.team.logo} alt="" size={28} />}
        <div>
          <b>
            {sit.downDistanceText ??
              (offense
                ? `${offense.team.abbreviation} ball${sit.possessionText ? ` at ${sit.possessionText}` : ""}`
                : (sit.possessionText ?? "Between plays"))}
          </b>
          {sit.drive && <p className="muted small">Drive: {sit.drive}</p>}
        </div>
      </div>
      {away && home && (
        <div className="gridiron" role="img" aria-label={sit.downDistanceText ?? "Field"}>
          <div className="end-zone" style={{ background: teamColor(away.team.color), width: `${ZONE}%` }}>
            <span>{away.team.abbreviation}</span>
          </div>
          <div className="end-zone right" style={{ background: teamColor(home.team.color), width: `${ZONE}%` }}>
            <span>{home.team.abbreviation}</span>
          </div>
          {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((yd) => (
            <div key={yd} className="yard-line" style={{ left: x(yd) }}>
              <span>{yd <= 50 ? yd : 100 - yd}</span>
            </div>
          ))}
          {pos?.lineToGain != null && pos.lineToGain > 0 && pos.lineToGain < 100 && (
            <div className="line-to-gain" style={{ left: x(pos.lineToGain) }} title="Line to gain" />
          )}
          {pos && (
            <div className="scrimmage" style={{ left: x(pos.ball) }}>
              <span className="football">{pos.offense === "away" ? "›" : "‹"}</span>
            </div>
          )}
        </div>
      )}
      {sit.lastPlay && (
        <div>
          <span className="section-title small">Last play</span>
          <p className="muted small">{sit.lastPlay}</p>
        </div>
      )}
    </section>
  );
}

/** Every score in the game, grouped by quarter / period; a player's own scores are picked out. */
export function ScoringPlays({
  g,
  player,
  title = "Scoring plays",
}: {
  g: BoxScore;
  player?: Pick<PlayerSummary, "id" | "name" | "shortName">;
  title?: string;
}) {
  const plays = g.scoringPlays ?? [];
  const mine = player ? plays.filter((p) => isPlayerScore(p, player)) : [];
  const [picked, setPicked] = useState<"mine" | "all" | null>(null);
  const tab = picked ?? (mine.length ? "mine" : "all");
  if (!plays.length) return null;
  const shown = tab === "mine" ? mine : plays;
  const groups: { period: number; plays: ScoringPlay[] }[] = [];
  for (const p of shown) {
    const last = groups.at(-1);
    if (last?.period === p.period) last.plays.push(p);
    else groups.push({ period: p.period, plays: [p] });
  }
  const [away, home] = g.teams;
  return (
    <section className="card scoring-plays">
      <h2 className="section-title">{title}</h2>
      {player && mine.length > 0 && (
        <div className="seg" role="tablist" aria-label="Scoring plays">
          <button role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "active" : ""} onClick={() => setPicked("mine")}>
            {player.shortName ?? player.name} ({mine.length})
          </button>
          <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "active" : ""} onClick={() => setPicked("all")}>
            All ({plays.length})
          </button>
        </div>
      )}
      {groups.map((grp) => (
        <div key={grp.period} className="score-group">
          <h3 className="section-title small">{periodName(g.sport, grp.period)}</h3>
          {grp.plays.map((p) => {
            const team = g.teams.find((t) => t.team.id === p.teamId)?.team;
            const isMine = !!player && tab === "all" && isPlayerScore(p, player);
            return (
              <div key={p.id} className={`score-play ${isMine ? "mine" : ""}`}>
                <div className="score-kind">
                  <TeamLogo src={team?.logo} alt="" size={28} />
                  {p.type && <b>{p.type}</b>}
                </div>
                <div className="score-text">
                  <span>{p.text}</span>
                  <span className="dim small">{[p.clock, team?.abbreviation].filter(Boolean).join(" · ")}</span>
                </div>
                {p.awayScore != null && p.homeScore != null && (
                  <div className="score-after">
                    <span className={p.teamId === away?.team.id ? "" : "muted"}>
                      {away?.team.abbreviation} {p.awayScore}
                    </span>
                    <span className={p.teamId === home?.team.id ? "" : "muted"}>
                      {home?.team.abbreviation} {p.homeScore}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}
