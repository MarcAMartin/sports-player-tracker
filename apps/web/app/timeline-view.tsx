"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { boxScore, formatGameDate, leagueLabel, playerKey, timeAgo, type PlayerSummary, type TimelineEvent } from "@player-radar/shared";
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
  const groups = useMemo(() => groupByPlayer(entries, timeline.data ?? []), [entries, timeline.data]);
  const shown = groups.filter((g) => filter === "all" || g.player.league === filter);

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Timeline</h1>
          <p className="muted">The {entries.length || ""} player{entries.length === 1 ? "" : "s"} you track, most recently active first. Tap a player to see more games.</p>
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
      ) : (
        <div className="pt-list">
          {shown.map((g) => (
            <PlayerTimeline key={playerKey(g.player)} group={g} />
          ))}
        </div>
      )}
    </>
  );
}

interface PlayerGroup {
  player: PlayerSummary;
  games: TimelineEvent[];
}

/** One group per tracked player (newest game first); players who played most recently come first. */
function groupByPlayer(entries: PlayerSummary[], events: TimelineEvent[]): PlayerGroup[] {
  const map = new Map<string, PlayerGroup>(entries.map((p) => [playerKey(p), { player: p, games: [] }]));
  for (const e of events) {
    const g = map.get(playerKey(e.player));
    if (!g) continue;
    g.player = e.player; // has the fresher headshot / team
    g.games.push(e);
  }
  const groups = [...map.values()];
  for (const g of groups) g.games.sort((a, b) => b.date.localeCompare(a.date));
  return groups.sort((a, b) => (b.games[0]?.date ?? "").localeCompare(a.games[0]?.date ?? ""));
}

function PlayerTimeline({ group }: { group: PlayerGroup }) {
  const [open, setOpen] = useState(false);
  const { player, games } = group;
  const [latest, ...older] = games;
  const meta = [player.position, player.team?.abbreviation, leagueLabel(player.league)].filter(Boolean).join(" · ");
  const panelId = `pt-${player.league}-${player.id}`;

  return (
    <section className="pt-card" style={{ borderTopColor: player.team?.color ? `#${player.team.color}` : undefined }}>
      <header className="pt-head">
        <Link href={playerHref(player)} className="pt-who">
          <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={52} />
          <span className="pt-name">
            <strong>{player.name}</strong>
            <span className="muted small">
              {meta}
              {latest && ` · played ${timeAgo(latest.date)}`}
            </span>
          </span>
        </Link>
        <Link href={playerHref(player)} className="btn small ghost pt-profile">
          Full profile →
        </Link>
      </header>

      {latest ? (
        <ol className="pt-games" id={panelId}>
          <GameRow e={latest} />
          {open && older.map((e) => <GameRow key={e.id} e={e} />)}
        </ol>
      ) : (
        <p className="muted small pt-empty">No recent games.</p>
      )}

      {older.length > 0 && (
        <button className="pt-toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
          {open ? "Show less" : `Show ${older.length} more game${older.length === 1 ? "" : "s"}`}
          <span className={`chev ${open ? "up" : ""}`} aria-hidden>
            ▾
          </span>
        </button>
      )}
    </section>
  );
}

function GameRow({ e }: { e: TimelineEvent }) {
  const g = e.game;
  const line = boxScore(e.labels, g.values, 5);
  const resultClass = g.result === "W" ? "win" : g.result === "L" ? "loss" : "";
  return (
    <li className="pt-game">
      <span className={`pt-result ${resultClass}`}>{g.result || "–"}</span>
      <div className="pt-game-body">
        <span className="muted small">
          {formatGameDate(g.date)} · {g.atVs} <TeamLogo src={g.opponent?.logo} alt="" size={16} /> {g.opponent?.abbreviation}
          {g.score && <span className={`${resultClass}-text`}> · {g.score}</span>}
        </span>
        <div className="tl-stats">
          {line.map((s) => (
            <span key={s.label}>
              <b>{s.value}</b> {s.label}
            </span>
          ))}
        </div>
      </div>
    </li>
  );
}
