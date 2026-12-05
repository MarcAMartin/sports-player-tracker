"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  boxScore,
  formatGameDate,
  leagueLabel,
  liveLine,
  playerKey,
  timeAgo,
  type PlayerSummary,
  type TimelineEvent,
  type TodayGame,
} from "@player-radar/shared";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { Empty, ErrorState, SkeletonCards } from "@/components/States";
import { BetLine } from "@/components/BetLine";
import { FilterBar } from "@/components/FilterBar";
import { gameHref, playerHref } from "@/lib/links";
import { matchesFilter, useFilter } from "@/lib/use-filter";

export function GamesView() {
  const { entries, ready, loadTimeline, loadToday } = useWatchlist();
  const signature = entries.map((e) => `${e.league}:${e.id}`).join(",");
  const timeline = useAsync(() => loadTimeline(), [signature], {
    keepPrevious: true,
  });
  // Upcoming games run to the end of tomorrow in this browser's time zone (`dayKey` rolls that
  // over at local midnight). Finished games are the last 18 hours, as before, so last night's
  // games are still there after midnight.
  const [dayKey, setDayKey] = useState(() => new Date().toDateString());
  useEffect(() => {
    const id = setInterval(() => setDayKey(new Date().toDateString()), 60_000);
    return () => clearInterval(id);
  }, []);
  const win = useMemo(() => localWindow(new Date(dayKey)), [dayKey]);
  const today = useAsync(
    () => loadToday({ from: new Date(Date.now() - RECENT_FINALS_MS).toISOString(), to: win.end.toISOString() }),
    [signature, dayKey],
    { keepPrevious: true },
  );
  const todayGames = today.data ?? [];
  const anyLive = todayGames.some((g) => g.state === "in");
  const reloadToday = today.reload;

  // Live box scores refresh every 30 seconds while a tracked player is on the court/field.
  useEffect(() => {
    const id = setInterval(reloadToday, anyLive ? 30_000 : 120_000);
    return () => clearInterval(id);
  }, [reloadToday, anyLive]);
  const { filter, update, clear } = useFilter("games");
  const { reload } = timeline;

  useEffect(() => {
    const id = setInterval(reload, 120_000);
    return () => clearInterval(id);
  }, [reload]);

  const groups = useMemo(
    () => groupByPlayer(entries, timeline.data ?? []),
    [entries, timeline.data],
  );
  const inLeague = (p: PlayerSummary) => matchesFilter(filter, p);
  const live = todayGames.filter((g) => g.state === "in" && inLeague(g.player));
  const finals = todayGames.filter(
    (g) => g.state === "post" && inLeague(g.player),
  );
  const upcoming = todayGames.filter((g) => g.state === "pre" && inLeague(g.player));
  const later = upcoming.filter((g) => new Date(g.date) < win.tomorrow);
  const tomorrow = upcoming.filter((g) => new Date(g.date) >= win.tomorrow);
  const liveKeys = new Set(live.map((g) => playerKey(g.player)));
  // Players in a live game first, then most recently active.
  const shown = groups
    .filter((g) => inLeague(g.player))
    .sort(
      (a, b) =>
        Number(liveKeys.has(playerKey(b.player))) -
        Number(liveKeys.has(playerKey(a.player))),
    );

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Games</h1>
          <p className="muted">
            The {entries.length || ""} player{entries.length === 1 ? "" : "s"}{" "}
            you track, live games first, then today&apos;s finals, what&apos;s
            coming up today and tomorrow, and recent games. Tap a game for the full box score.
          </p>
        </div>
      </section>

      <FilterBar players={entries} filter={filter} update={update} clear={clear} playerPicker shown={shown.length} />

      {timeline.error && !timeline.data ? (
        <ErrorState error={timeline.error} onRetry={reload} />
      ) : !ready || (timeline.loading && !timeline.data) ? (
        <SkeletonCards count={4} />
      ) : entries.length === 0 ? (
        <Empty title="No games yet">
          <p className="muted">
            Track a few players and every game they play will show up here with
            their stat line.
          </p>
          <Link href="/tracker" className="btn primary">
            Find players to track
          </Link>
        </Empty>
      ) : shown.length === 0 ? (
        <Empty title="No players match these filters">
          <button className="btn" onClick={clear}>
            Clear filters
          </button>
        </Empty>
      ) : (
        <>
          {live.length > 0 && (
            <TodaySection title="Live now" live>
              {live.map((g) => (
                <TodayCard key={g.id} g={g} />
              ))}
            </TodaySection>
          )}
          {finals.length > 0 && (
            <TodaySection title="Earlier today">
              {finals.map((g) => (
                <TodayCard key={g.id} g={g} />
              ))}
            </TodaySection>
          )}
          {later.length > 0 && (
            <TodaySection title="Later today">
              {later.map((g) => (
                <TodayCard key={g.id} g={g} />
              ))}
            </TodaySection>
          )}
          {tomorrow.length > 0 && (
            <TodaySection
              title={`Tomorrow · ${win.tomorrow.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}`}
            >
              {tomorrow.map((g) => (
                <TodayCard key={g.id} g={g} />
              ))}
            </TodaySection>
          )}
          <section className="tl-section">
            {todayGames.length > 0 && (
              <h2 className="tl-section-title">Recent games</h2>
            )}
            <div className="pt-list">
              {shown.map((g) => (
                <PlayerTimeline
                  key={playerKey(g.player)}
                  group={g}
                  live={liveKeys.has(playerKey(g.player))}
                />
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}

const RECENT_FINALS_MS = 18 * 60 * 60 * 1000;

/** Local midnight today, tomorrow, and the day after (the end of tomorrow). */
function localWindow(d: Date) {
  const at = (days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  return { start: at(0), tomorrow: at(1), end: at(2) };
}

interface PlayerGroup {
  player: PlayerSummary;
  games: TimelineEvent[];
}

/** One group per tracked player (newest game first); players who played most recently come first. */
function groupByPlayer(
  entries: PlayerSummary[],
  events: TimelineEvent[],
): PlayerGroup[] {
  const map = new Map<string, PlayerGroup>(
    entries.map((p) => [playerKey(p), { player: p, games: [] }]),
  );
  for (const e of events) {
    const g = map.get(playerKey(e.player));
    if (!g) continue;
    g.player = e.player; // has the fresher headshot / team
    g.games.push(e);
  }
  const groups = [...map.values()];
  for (const g of groups) g.games.sort((a, b) => b.date.localeCompare(a.date));
  return groups.sort((a, b) =>
    (b.games[0]?.date ?? "").localeCompare(a.games[0]?.date ?? ""),
  );
}

function TodaySection({
  title,
  live = false,
  children,
}: {
  title: string;
  live?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="tl-section">
      <h2 className={`tl-section-title ${live ? "live" : ""}`}>
        {live && <span className="live-dot" aria-hidden />}
        {title}
      </h2>
      <div className="today-grid">{children}</div>
    </section>
  );
}

/** Score + the player's box-score line for a game today (live, final or upcoming). */
function TodayCard({ g }: { g: TodayGame }) {
  const { player } = g;
  const mine = g.competitors.find((c) => c.id === g.teamId);
  const resultClass =
    g.state === "post" && mine?.winner != null
      ? mine.winner
        ? "win"
        : "loss"
      : "";
  const away =
    g.competitors.find((c) => c.homeAway === "away") ?? g.competitors[0];
  const home =
    g.competitors.find((c) => c.homeAway === "home") ?? g.competitors[1];
  const time =
    g.state === "pre"
      ? new Date(g.date).toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        })
      : g.statusText;

  return (
    <Link
      href={gameHref(
        { sport: player.sport, league: player.league, eventId: g.eventId },
        player.id,
      )}
      className={`today-card ${g.state}`}
    >
      <div className="today-head">
        <Avatar
          name={player.name}
          src={player.headshot}
          color={player.team?.color}
          size={44}
        />
        <span className="pt-name">
          <strong>{player.name}</strong>
          <span className="muted small">
            {[player.team?.abbreviation, leagueLabel(player.league)]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span className={`today-status ${g.state}`}>
          {g.state === "in" && <span className="live-dot" aria-hidden />}
          {g.state === "post" && resultClass
            ? `${resultClass === "win" ? "W" : "L"} · `
            : ""}
          {time}
        </span>
      </div>

      <div className="today-score">
        {[away, home].filter(Boolean).map((c, i) => (
          <span
            key={c!.id ?? i}
            className={`today-team ${c!.id === g.teamId ? "mine" : ""}`}
          >
            <TeamLogo src={c!.logo} alt="" size={22} />
            <span>{c!.abbreviation}</span>
            {c!.score != null && <b>{c!.score}</b>}
          </span>
        ))}
      </div>

      {g.state === "pre" ? null : g.didNotPlay ? (
        <p className="muted small today-dnp">Did not play</p>
      ) : g.stats.length ? (
        g.stats.map((line, i) => (
          <div key={i} className="today-line">
            {line.category && (
              <span className="today-cat">{line.category}</span>
            )}
            <div className="tl-stats">
              {liveLine(
                line.labels,
                line.values,
                g.stats.length > 1 ? 4 : 6,
              ).map((s) => (
                <span key={s.label}>
                  <b>{s.value}</b> {s.label}
                </span>
              ))}
            </div>
          </div>
        ))
      ) : (
        <p className="muted small today-dnp">
          {g.state === "in" ? "No stats yet" : "No box score available"}
        </p>
      )}
      <BetLine game={g} />
    </Link>
  );
}

function PlayerTimeline({
  group,
  live = false,
}: {
  group: PlayerGroup;
  live?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { player, games } = group;
  const [latest, ...older] = games;
  const meta = [
    player.position,
    player.team?.abbreviation,
    leagueLabel(player.league),
  ]
    .filter(Boolean)
    .join(" · ");
  const panelId = `pt-${player.league}-${player.id}`;

  return (
    <section
      className="pt-card"
      style={{
        borderTopColor: player.team?.color
          ? `#${player.team.color}`
          : undefined,
      }}
    >
      <header className="pt-head">
        <Link href={playerHref(player)} className="pt-who">
          <Avatar
            name={player.name}
            src={player.headshot}
            color={player.team?.color}
            size={52}
          />
          <span className="pt-name">
            <strong>
              {player.name}
              {live && <span className="live-badge">LIVE</span>}
            </strong>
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
        <button
          className="pt-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
        >
          {open
            ? "Show less"
            : `Show ${older.length} more game${older.length === 1 ? "" : "s"}`}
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
    <li>
      <Link
        href={gameHref(
          {
            sport: e.player.sport,
            league: e.player.league,
            eventId: g.eventId,
          },
          e.player.id,
        )}
        className="pt-game"
      >
        <span className={`pt-result ${resultClass}`}>{g.result || "–"}</span>
        <div className="pt-game-body">
          <span className="muted small">
            {formatGameDate(g.date)} · {g.atVs}{" "}
            <TeamLogo src={g.opponent?.logo} alt="" size={16} />{" "}
            {g.opponent?.abbreviation}
            {g.score && (
              <span className={`${resultClass}-text`}> · {g.score}</span>
            )}
          </span>
          <div className="tl-stats">
            {line.map((s) => (
              <span key={s.label}>
                <b>{s.value}</b> {s.label}
              </span>
            ))}
          </div>
        </div>
        <span className="pt-go" aria-hidden>
          ›
        </span>
      </Link>
    </li>
  );
}
