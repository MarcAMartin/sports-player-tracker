"use client";

import Link from "next/link";
import { describeGame, formatGameDate, leagueLabel, teamColor, type FeedCard as Card } from "@player-radar/shared";
import { playerHref } from "@/lib/links";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";
import { InjuryBanner } from "./InjuryBanner";

/** Pick a handful of box-score columns worth showing for the most recent game. */
function lastGameLine(card: Card): { label: string; value: string }[] {
  const g = card.lastGame;
  const labels = card.lastGameLabels ?? [];
  if (!g) return [];
  const wanted = ["PTS", "REB", "AST", "YDS", "TD", "CMP", "G", "A", "H", "HR", "RBI", "SOG", "SV", "REC"];
  const picks = wanted.map((w) => labels.indexOf(w)).filter((i) => i >= 0 && g.values[i] != null);
  const idx = picks.length ? picks.slice(0, 4) : labels.slice(0, 4).map((_, i) => i);
  return idx.map((i) => ({ label: labels[i], value: g.values[i] }));
}

export function FeedCard({ card }: { card: Card }) {
  const { player } = card;
  const color = teamColor(player.team?.color);
  const line = lastGameLine(card);
  return (
    <Link
      href={playerHref(player)}
      className={`card feed-card ${card.injury ? `injured ${card.injury.severity}` : ""}`}
      style={{ ["--team" as string]: color }}
    >
      <div className="feed-card-head">
        <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={60} />
        <div className="feed-card-title">
          <strong>{player.name}</strong>
          <span className="muted">
            {[player.position, player.team?.abbreviation, leagueLabel(player.league)].filter(Boolean).join(" · ")}
          </span>
        </div>
        <FollowButton player={player} compact />
      </div>

      {card.injury && <InjuryBanner injury={card.injury} />}

      {card.error ? (
        <p className="muted small">Couldn&apos;t load latest stats: {card.error}</p>
      ) : (
        <>
          {card.highlights.length > 0 && (
            <div className="highlights">
              {card.highlights.slice(0, 4).map((h) => (
                <div key={h.name} className="highlight">
                  <span className="hl-value">{h.value}</span>
                  <span className="hl-label">{h.label}</span>
                </div>
              ))}
            </div>
          )}
          {card.lastGame && (
            <div className="last-game">
              <span className={`result ${card.lastGame.result === "W" ? "win" : card.lastGame.result === "L" ? "loss" : ""}`}>
                {card.lastGame.result ?? "–"}
              </span>
              <span className="muted small">
                {formatGameDate(card.lastGame.date)} {card.lastGame.atVs} {card.lastGame.opponent?.abbreviation} {card.lastGame.score}
              </span>
              <span className="line">
                {line.map((s) => (
                  <span key={s.label}>
                    <b>{s.value}</b> {s.label}
                  </span>
                ))}
              </span>
            </div>
          )}
          {card.game && card.gameLabel?.toLowerCase().includes("next") && (
            <p className="next-game small">
              <span className="pill">Next</span> {describeGame(card.game)}
            </p>
          )}
        </>
      )}
    </Link>
  );
}

/** The slim, one-row version of FeedCard for the List layout. */
export function FeedRow({ card }: { card: Card }) {
  const { player } = card;
  const line = lastGameLine(card);
  const g = card.lastGame;
  const next = card.game && card.gameLabel?.toLowerCase().includes("next") ? card.game : null;
  return (
    <Link
      href={playerHref(player)}
      className={`feed-row ${card.injury ? `injured ${card.injury.severity}` : ""}`}
      style={{ ["--team" as string]: teamColor(player.team?.color) }}
    >
      <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={40} />
      <span className="slim-body">
        <span className="slim-top">
          <strong>{player.name}</strong>
          {card.injury && <span className={`row-injury ${card.injury.severity}`}>{card.injury.status}</span>}
          <span className="muted">{[player.position, player.team?.abbreviation, leagueLabel(player.league)].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="slim-line">
          {card.error ? (
            <span className="muted">Stats unavailable</span>
          ) : g ? (
            <>
              <b className={g.result === "W" ? "win-text" : g.result === "L" ? "loss-text" : ""}>{g.result ?? "–"}</b>
              <span className="muted">
                {formatGameDate(g.date)} {g.atVs} {g.opponent?.abbreviation}
              </span>
              {line.map((s) => (
                <span key={s.label}>
                  <b>{s.value}</b> <small>{s.label}</small>
                </span>
              ))}
            </>
          ) : next ? (
            <span className="muted">Next: {describeGame(next)}</span>
          ) : (
            <span className="muted">No recent games</span>
          )}
        </span>
      </span>
      {card.highlights.length > 0 && (
        <span className="feed-row-avg" aria-label="Season averages">
          {card.highlights.slice(0, 3).map((h) => (
            <span key={h.name}>
              <b>{h.value}</b>
              <small>{h.label}</small>
            </span>
          ))}
        </span>
      )}
      <FollowButton player={player} compact />
    </Link>
  );
}
