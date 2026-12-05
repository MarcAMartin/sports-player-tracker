"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { boxScore, groupByDay, leagueLabel, timeAgo, type TimelineEvent } from "@player-radar/shared";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { Empty, ErrorState, SkeletonCards } from "@/components/States";
import { api } from "@/lib/api";
import { playerHref } from "@/lib/links";

type Filter = "all" | "game" | "news";

export function TimelineView() {
  const { entries, ready } = useWatchlist();
  const signature = entries.map((e) => `${e.league}:${e.id}`).join(",");
  const timeline = useAsync(() => api.timeline(), [signature], { keepPrevious: true });
  const [filter, setFilter] = useState<Filter>("all");
  const { reload } = timeline;

  useEffect(() => {
    const id = setInterval(reload, 120_000);
    return () => clearInterval(id);
  }, [reload]);

  const events = (timeline.data ?? []).filter((e) => filter === "all" || e.type === filter);

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Timeline</h1>
          <p className="muted">Games and news from the {entries.length || ""} player{entries.length === 1 ? "" : "s"} you track, newest first.</p>
        </div>
        <div className="chip-row">
          {(["all", "game", "news"] as Filter[]).map((f) => (
            <button key={f} className={`chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : f === "game" ? "Games" : "News"}
            </button>
          ))}
        </div>
      </section>

      {timeline.error && !timeline.data ? (
        <ErrorState error={timeline.error} onRetry={reload} />
      ) : !ready || (timeline.loading && !timeline.data) ? (
        <SkeletonCards count={4} />
      ) : entries.length === 0 ? (
        <Empty title="Nothing on your timeline yet">
          <p className="muted">Track a few players and their games and headlines will show up here.</p>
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
                  <li key={e.id}>{e.type === "game" ? <GameEvent e={e} /> : <NewsEvent e={e} />}</li>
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
  const g = e.game!;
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

function NewsEvent({ e }: { e: TimelineEvent }) {
  const n = e.news!;
  return (
    <a href={n.url} target="_blank" rel="noreferrer" className="tl-card news">
      <span className="tl-dot news" aria-hidden />
      <Avatar name={e.player.name} src={e.player.headshot} color={e.player.team?.color} size={44} />
      <div className="tl-body">
        <span className="muted small">
          📰 {e.player.name} · {timeAgo(n.published)}
        </span>
        <strong className="tl-headline">{n.headline}</strong>
      </div>
      {n.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="tl-thumb" src={n.image} alt="" loading="lazy" onError={(ev) => (ev.currentTarget.style.display = "none")} />
      )}
    </a>
  );
}
