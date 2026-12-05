"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { boxScore, groupByDay, leagueLabel, type TimelineEvent } from "@player-radar/shared";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { Empty, ErrorState, SkeletonCards } from "@/components/States";
import { playerHref } from "@/lib/links";

export function TimelineView() {
  const { entries, ready, loadTimeline } = useWatchlist();
  const signature = entries.map((e) => `${e.league}:${e.id}`).join(",");
  const timeline = useAsync(() => loadTimeline(), [signature], { keepPrevious: true });
  const [filter, setFilter] = useState("all");
  const { reload } = timeline;

  useEffect(() => {
    const id = setInterval(reload, 120_000);
    return () => clearInterval(id);
  }, [reload]);

  const leagues = [...new Set(entries.map((e) => e.league))];
  const events = (timeline.data ?? []).filter((e) => filter === "all" || e.player.league === filter);

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Timeline</h1>
          <p className="muted">Every game from the {entries.length || ""} player{entries.length === 1 ? "" : "s"} you track, newest first.</p>
        </div>
        {leagues.length > 1 && (
          <div className="chip-row">
            {["all", ...leagues].map((f) => (
              <button key={f} className={`chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : leagueLabel(f)}
              </button>
            ))}
          </div>
        )}
      </section>

      {timeline.error && !timeline.data ? (
        <ErrorState error={timeline.error} onRetry={reload} />
      ) : !ready || (timeline.loading && !timeline.data) ? (
        <SkeletonCards count={4} />
      ) : entries.length === 0 ? (
        <Empty title="Nothing on your timeline yet">
          <p className="muted">Track a few players and every game they play will show up here with their stat line.</p>
          <Link href="/tracker" className="btn primary">
            Find players to track
          </Link>
        </Empty>
      ) : events.length === 0 ? (
        <Empty title="No recent activity" />
      ) : (
        <div className="timeline">
          {groupByDay(events).map((g) => (
            <section key={g.day} className="timeline-day">
              <h2 className="timeline-day-label">{g.day}</h2>
              <ol>
                {g.items.map((e) => (
                  <li key={e.id}>
                    <GameEvent e={e} />
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function GameEvent({ e }: { e: TimelineEvent }) {
  const g = e.game;
  const line = boxScore(e.labels, g.values, 5);
  return (
    <Link href={playerHref(e.player)} className="tl-card">
      <span className={`tl-dot ${g.result === "W" ? "win" : g.result === "L" ? "loss" : ""}`} aria-hidden />
      <Avatar name={e.player.name} src={e.player.headshot} color={e.player.team?.color} size={44} />
      <div className="tl-body">
        <div className="tl-title">
          <strong>{e.player.name}</strong>
          <span className="muted small">
            {g.atVs} <TeamLogo src={g.opponent?.logo} alt="" size={16} /> {g.opponent?.abbreviation} ·{" "}
            <span className={g.result === "W" ? "win-text" : g.result === "L" ? "loss-text" : ""}>
              {g.result} {g.score}
            </span>{" "}
            · {leagueLabel(e.player.league)}
          </span>
        </div>
        <div className="tl-stats">
          {line.map((s) => (
            <span key={s.label}>
              <b>{s.value}</b> {s.label}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}
