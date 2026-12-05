"use client";

import Link from "next/link";
import { useState } from "react";
import { leagueLabel, type ScheduleGame } from "@player-radar/shared";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { BetLine } from "@/components/BetLine";
import { gameHref } from "@/lib/links";

/** The next games across every tracked player: one row per game, with who's playing and the lines. */
export function UpNext({
  games,
  loading,
  error,
  compact = false,
}: {
  games: ScheduleGame[];
  loading: boolean;
  error?: Error;
  /** Phones / narrow windows: start with 3 and offer the rest. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const visible = compact && !open ? games.slice(0, 3) : games;
  return (
    <section
      className={`up-next${compact ? " compact" : ""}`}
      aria-label="Up next"
    >
      <h2 className="tl-section-title">Up next</h2>
      {error && !games.length ? (
        <p className="muted small">
          Couldn&apos;t load the schedule: {error.message}
        </p>
      ) : loading && !games.length ? (
        <p className="muted small">Loading schedule…</p>
      ) : !games.length ? (
        <p className="muted small">No upcoming games scheduled.</p>
      ) : (
        <>
          <ol className="up-next-list">
            {visible.map((g) => (
              <UpNextRow key={`${g.league}:${g.eventId}`} g={g} />
            ))}
          </ol>
          {compact && games.length > 3 && (
            <button
              className="pt-toggle"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? "Show less" : `Show all ${games.length} games`}
              <span className={`chev ${open ? "up" : ""}`} aria-hidden>
                ▾
              </span>
            </button>
          )}
        </>
      )}
    </section>
  );
}

function UpNextRow({ g }: { g: ScheduleGame }) {
  const d = new Date(g.date);
  const away =
    g.competitors.find((c) => c.homeAway === "away") ?? g.competitors[0];
  const home =
    g.competitors.find((c) => c.homeAway === "home") ?? g.competitors[1];
  const when = `${d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })} · ${
    g.timeValid
      ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : "TBD"
  }`;
  return (
    <li>
      <Link href={gameHref(g, g.players[0]?.id)} className="up-next-game">
        <div className="up-next-top">
          <span className="small">
            <b>{when}</b>
          </span>
          <span className="up-next-league">{leagueLabel(g.league)}</span>
        </div>
        <div className="up-next-matchup">
          <TeamLogo src={away?.logo} alt="" size={18} />
          <b>{away?.abbreviation}</b>
          <span className="muted">@</span>
          <TeamLogo src={home?.logo} alt="" size={18} />
          <b>{home?.abbreviation}</b>
          {g.broadcast && (
            <span className="muted small up-next-tv">{g.broadcast}</span>
          )}
        </div>
        <div className="up-next-players">
          {g.players.slice(0, 4).map((p) => (
            <span key={p.id} className="up-next-player">
              <Avatar
                name={p.name}
                src={p.headshot}
                color={p.team?.color}
                size={20}
              />
              <span className="small">{p.shortName ?? p.name}</span>
            </span>
          ))}
          {g.players.length > 4 && (
            <span className="muted small">+{g.players.length - 4}</span>
          )}
        </div>
        {g.odds ? (
          <BetLine
            game={{ state: "pre", competitors: g.competitors, odds: g.odds }}
          />
        ) : (
          <span className="muted small bet-none">Lines not posted yet</span>
        )}
      </Link>
    </li>
  );
}
