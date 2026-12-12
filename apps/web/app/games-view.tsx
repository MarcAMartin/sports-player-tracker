"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  boxScore,
  fantasyPoints,
  formatGameDate,
  leagueLabel,
  liveLine,
  playerKey,
  timeAgo,
  type InjuryReport,
  type PlayerSummary,
  type TimelineEvent,
  type TodayGame,
  type GameLines,
} from "@player-radar/shared";
import { useAsync, useAuth, useWatchlist } from "@player-radar/shared/react";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { Empty, ErrorState, LogoLoader } from "@/components/States";
import { BetLine } from "@/components/BetLine";
import { UpNext } from "@/components/UpNext";
import { TopGames } from "@/components/TopGames";
import { api } from "@/lib/api";
import { FilterBar, LeagueGroups, shouldGroupByLeague } from "@/components/FilterBar";
import { gameHref, playerHref } from "@/lib/links";
import { matchesFilter, useFilter } from "@/lib/use-filter";
import { ViewToggle } from "@/components/ViewToggle";
import { RefreshNote } from "@/components/RefreshNote";
import { useViewMode } from "@/lib/use-view-mode";
import { loadSnapshot, saveSnapshot, type WatchSnapshot } from "@/lib/watch-snapshot";

export function GamesView() {
  const { entries: savedEntries, revision, ready, loadTimeline, loadToday, loadSchedule } =
    useWatchlist();
  const owner = useAuth().user?.id ?? "guest";
  // The last Player Watch this browser showed: painted right away on a fresh visit, until the
  // new data arrives (read after mount, since the server render has no localStorage).
  const [cached, setCached] = useState<WatchSnapshot>();
  useEffect(() => setCached(loadSnapshot(owner)), [owner]);
  const entries = ready || !cached ? savedEntries : cached.entries;
  const followed = useMemo(() => new Set(entries.map(playerKey)), [entries]);
  const timeline = useAsync(() => loadTimeline(), [revision], {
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
    () =>
      loadToday({
        from: new Date(Date.now() - RECENT_FINALS_MS).toISOString(),
        to: win.end.toISOString(),
      }),
    [revision, dayKey],
    { keepPrevious: true },
  );
  const timelineData = timeline.data ?? cached?.timeline;
  // A saved copy of today's games is only worth showing if it's from the last few hours.
  const todayData =
    today.data ?? (cached && Date.now() - cached.at < 6 * 3_600_000 ? cached.today : undefined);
  // Drop a removed player's games right away, before the refreshed data arrives.
  const todayGames = (todayData ?? []).filter((g) => followed.has(playerKey(g.player)));

  // Save what's on screen for the next visit (at most once a minute: live games refresh every 20 s).
  const savedAt = useRef(0);
  const savedToday = useRef(false);
  useEffect(() => {
    if (!ready || !timeline.data) return;
    if (Date.now() - savedAt.current < 60_000 && (savedToday.current || !today.data)) return;
    savedAt.current = Date.now();
    savedToday.current = !!today.data;
    saveSnapshot({ owner, at: Date.now(), entries: savedEntries, timeline: timeline.data, today: today.data });
  }, [ready, owner, savedEntries, timeline.data, today.data]);
  const anyLive = todayGames.some((g) => g.state === "in");
  const reloadToday = today.reload;

  // Live box scores (and fantasy points) refresh every 20 seconds while a tracked player is
  // playing, and right away when you come back to the tab or app.
  const every = anyLive ? 20_000 : 120_000;
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") reloadToday();
    }, every);
    const onVisible = () => {
      if (document.visibilityState === "visible") reloadToday();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reloadToday, every]);
  // The next games across all tracked players (the "Up next" rail), refreshed every 10 minutes.
  const schedule = useAsync(() => loadSchedule(), [revision], {
    keepPrevious: true,
  });
  const reloadSchedule = schedule.reload;
  useEffect(() => {
    const id = setInterval(reloadSchedule, 600_000);
    return () => clearInterval(id);
  }, [reloadSchedule]);
  const { filter, update, clear } = useFilter("games");
  const compact = useViewMode() === "list";
  const { reload } = timeline;

  useEffect(() => {
    const id = setInterval(reload, 120_000);
    return () => clearInterval(id);
  }, [reload]);

  const groups = useMemo(
    () => groupByPlayer(entries, timelineData ?? []),
    [entries, timelineData],
  );
  const inLeague = (p: PlayerSummary) => matchesFilter(filter, p);
  const live = todayGames.filter((g) => g.state === "in" && inLeague(g.player));
  const finals = todayGames.filter(
    (g) => g.state === "post" && inLeague(g.player),
  );
  const upcoming = todayGames.filter(
    (g) => g.state === "pre" && inLeague(g.player),
  );
  const later = upcoming.filter((g) => new Date(g.date) < win.tomorrow);
  const tomorrow = upcoming.filter((g) => new Date(g.date) >= win.tomorrow);
  const upNext = (schedule.data ?? [])
    .filter((g) => g.players.some(inLeague))
    .slice(0, 10);
  const upNextProps = {
    games: upNext,
    loading: schedule.loading,
    error: schedule.error,
  };
  const logs = new Map(groups.map((g) => [playerKey(g.player), g.games]));
  const liveKeys = new Set(live.map((g) => playerKey(g.player)));
  const liveByPlayer = new Map(live.map((g) => [playerKey(g.player), g]));
  // Today's finals open each player's Recent games, newest first.
  const finalsByPlayer = new Map<string, TodayGame[]>();
  for (const g of [...finals].sort((a, b) => b.date.localeCompare(a.date))) {
    const key = playerKey(g.player);
    finalsByPlayer.set(key, [...(finalsByPlayer.get(key) ?? []), g]);
  }
  const lastPlayed = (g: PlayerGroup) =>
    Math.max(
      Date.parse(finalsByPlayer.get(playerKey(g.player))?.[0]?.date ?? "") || 0,
      Date.parse(g.games[0]?.date ?? "") || 0,
    );
  // Players in a live game first, then most recently active (a final today counts even
  // before it reaches the player's game log).
  const shown = groups
    .filter((g) => inLeague(g.player))
    .sort(
      (a, b) =>
        Number(liveKeys.has(playerKey(b.player))) -
          Number(liveKeys.has(playerKey(a.player))) ||
        lastPlayed(b) - lastPlayed(a),
    );

  // Refreshing what's on screen: "Refreshing…" in the note. The saved copy from last visit also
  // gets shimmering card outlines until fresh data replaces it (routine refreshes don't).
  const refreshing = (today.loading && !!todayData) || (timeline.loading && !!timelineData);
  const stale =
    (today.loading && !today.data && !!todayData) ||
    (timeline.loading && !timeline.data && !!timelineData);
  const note = (
    <RefreshNote
      interval={every}
      updatedAt={today.updatedAt ?? (todayData ? cached?.at : undefined)}
      loading={refreshing}
      onRefresh={reloadToday}
    />
  );

  return (
    <div className={`games-layout ${compact ? "compact" : ""} ${stale ? "is-refreshing" : ""}`}>
      <div className="games-main">
        <section className="page-head">
          <div>
            <h1>Player Watch</h1>
            <p className="muted">
              The {entries.length || ""} player{entries.length === 1 ? "" : "s"}{" "}
              you track, live games first, then what&apos;s coming up today and
              tomorrow, and recent games with today&apos;s finals on top. Tap a
              game for the full box score.
            </p>
          </div>
        </section>

        <FilterBar
          id="watch"
          search
          players={entries}
          filter={filter}
          update={update}
          clear={clear}
          playerPicker
          shown={shown.length}
          trailing={entries.length > 0 ? <ViewToggle /> : undefined}
        />

        {timeline.error && !timelineData ? (
          <ErrorState error={timeline.error} onRetry={reload} />
        ) : !timelineData && (!ready || timeline.loading) ? (
          <LogoLoader />
        ) : entries.length === 0 ? (
          <>
            <div className="watch-empty">
              <div>
                <strong>Track a few players to fill this page</strong>
                <p className="muted small">Every game they play shows up here with their stat line, live.</p>
              </div>
              <Link href="/tracker" className="btn primary">
                Find players to track
              </Link>
            </div>
            <TopGames />
          </>
        ) : shown.length === 0 ? (
          <Empty title="No players match these filters">
            <button className="btn" onClick={clear}>
              Clear filters
            </button>
          </Empty>
        ) : (
          <>
            {live.length === 0 && note}
            {live.length > 0 && (
              <TodaySection title="Live now" live note={note}>
                <LeagueGroups items={live} league={(g) => g.player.league} group={shouldGroupByLeague(filter, false)} order={filter.leagues} render={(g) => <TodayCard key={g.id} g={g} log={logs.get(playerKey(g.player))} />} />
              </TodaySection>
            )}
            {later.length > 0 && (
              <TodaySection title="Later today">
                <LeagueGroups items={later} league={(g) => g.player.league} group={shouldGroupByLeague(filter, false)} order={filter.leagues} render={(g) => <TodayCard key={g.id} g={g} log={logs.get(playerKey(g.player))} />} />
              </TodaySection>
            )}
            {tomorrow.length > 0 && (
              <TodaySection
                title={`Tomorrow · ${win.tomorrow.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}`}
              >
                <LeagueGroups items={tomorrow} league={(g) => g.player.league} group={shouldGroupByLeague(filter, false)} order={filter.leagues} render={(g) => <TodayCard key={g.id} g={g} log={logs.get(playerKey(g.player))} />} />
              </TodaySection>
            )}
            <div className="up-next-inline">
              <UpNext {...upNextProps} compact />
            </div>
            <section className="tl-section">
              {todayGames.length > 0 && (
                <h2 className="tl-section-title">Recent games</h2>
              )}
              <div className="pt-list">
                <LeagueGroups
                  items={shown}
                  league={(g) => g.player.league}
                  group={shouldGroupByLeague(filter, false)}
                  order={filter.leagues}
                  render={(g) => (
                    <PlayerTimeline
                      key={playerKey(g.player)}
                      group={g}
                      finals={finalsByPlayer.get(playerKey(g.player)) ?? []}
                      live={liveKeys.has(playerKey(g.player))}
                      liveGame={liveByPlayer.get(playerKey(g.player))}
                      compact={compact}
                    />
                  )}
                />
              </div>
            </section>
          </>
        )}
      </div>
      {entries.length > 0 && (
        <aside className="up-next-rail">
          <UpNext {...upNextProps} />
        </aside>
      )}
    </div>
  );
}

const RECENT_FINALS_MS = 18 * 60 * 60 * 1000;

/** Local midnight today, tomorrow, and the day after (the end of tomorrow). */
function localWindow(d: Date) {
  const at = (days: number) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  return { start: at(0), tomorrow: at(1), end: at(2) };
}

interface PlayerGroup {
  player: PlayerSummary;
  games: TimelineEvent[];
  /** Current injury report (Out, Questionable…). */
  injury?: InjuryReport;
}

type Hurt = { label: string; severity: "out" | "warn"; detail?: string };

/** The status to flag next to a player: today's game status first (hurt in it, ruled out), else the injury report. */
function hurtLabel(group: PlayerGroup, game?: TodayGame): Hurt | undefined {
  const g = game?.injury;
  if (g) return { label: g.inGame ? "Injured" : g.status, severity: g.severity, detail: g.detail };
  const r = group.injury;
  // Playing in today's game (has stats) beats an earlier report: it was a last-minute change.
  if (!r || (game && game.state !== "pre" && game.stats.length)) return undefined;
  return {
    label: r.status,
    severity: r.severity === "out" ? "out" : "warn",
    detail: [r.side, r.type].filter(Boolean).join(" ") || undefined,
  };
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
    g.injury ??= e.injury;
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
  note,
  children,
}: {
  title: string;
  live?: boolean;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="tl-section">
      <h2 className={`tl-section-title ${live ? "live" : ""}`}>
        {live && <span className="live-dot" aria-hidden />}
        {title}
      </h2>
      {note}
      <div className="today-grid">{children}</div>
    </section>
  );
}

/**
 * Score + the player's box-score line for a game today (live, final or upcoming).
 * Inside a player's Recent games (`showPlayer` off) the header shows the date instead.
 */
function TodayCard({
  g,
  showPlayer = true,
  log,
}: {
  g: TodayGame;
  showPlayer?: boolean;
  /** The player's game log, newest first: the Full layout adds their recent form from it. */
  log?: TimelineEvent[];
}) {
  const { player } = g;
  const compact = useViewMode() === "list";
  const full = !compact && showPlayer;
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
  const router = useRouter();
  // Tapping the player (not the score) opens the game with their line and fantasy points on top.
  const focusHref = gameHref({ sport: player.sport, league: player.league, eventId: g.eventId }, player.id, true);
  const openFocus = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    router.push(focusHref);
  };

  return (
    <Link
      href={gameHref(
        { sport: player.sport, league: player.league, eventId: g.eventId },
        player.id,
      )}
      className={`today-card ${g.state} ${showPlayer ? "" : "nested"} ${g.injury ? `injured-${g.injury.severity}` : ""}`}
    >
      <div className="today-head">
        {showPlayer ? (
          <span
            className="today-who"
            role="link"
            tabIndex={0}
            aria-label={`${player.name} in this game`}
            onClick={openFocus}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && openFocus(e)}
          >
            <Avatar
              name={player.name}
              src={player.headshot}
              color={player.team?.color}
              size={compact ? 32 : 44}
            />
            <span className="pt-name">
              <strong>
                {player.name}
                {g.injury && (
                  <span className={`name-inj ${g.injury.severity}`} title={g.injury.detail}>
                    {g.injury.inGame ? "Injured" : g.injury.status}
                  </span>
                )}
              </strong>
              <span className="muted small">
                {[full && player.position, player.team?.abbreviation, leagueLabel(player.league)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </span>
        ) : (
          <span className="pt-name muted small">{formatGameDate(g.date)}</span>
        )}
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

      {g.injury && (
        <div className={`today-injury ${g.injury.severity}`}>
          <span aria-hidden>{g.injury.severity === "out" ? "⛔" : "⚠️"}</span>
          <span>
            <b>{g.injury.inGame ? "Injured in this game" : g.injury.severity === "out" ? `${g.injury.status} for this game` : g.injury.status}</b>
            {g.injury.detail ? ` · ${g.injury.detail}` : ""}
          </span>
        </div>
      )}

      {g.state === "pre" || (g.injury?.severity === "out" && !g.stats.length) ? null : g.didNotPlay ? (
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
                full ? 12 : g.stats.length > 1 ? 4 : 6,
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
      {player.sport === "football" && g.state !== "pre" && <FantasyLine stats={g.stats} live={g.state === "in"} />}
      {full && log && <RecentForm log={log} eventId={g.eventId} showLast={g.state === "pre"} />}
      <BetLine game={g} />
    </Link>
  );
}

/** Full layout: the player's averages over their last 5 games and, before a game, how their last one went. */
function RecentForm({ log, eventId, showLast }: { log: TimelineEvent[]; eventId: string; showLast: boolean }) {
  const recent = log.filter((e) => e.game.eventId !== eventId).slice(0, 5);
  const last = recent[0];
  if (!last) return null;
  const avgs = boxScore(last.labels, last.game.values, 4)
    .map(({ label }) => {
      const nums = recent
        .map((e) => e.game.values[e.labels.indexOf(label)])
        .filter((v) => v != null && v !== "" && Number.isFinite(Number(v)))
        .map(Number);
      return nums.length >= 2 ? { label, value: (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) } : null;
    })
    .filter((x): x is { label: string; value: string } => !!x);
  const lastLine = showLast ? boxScore(last.labels, last.game.values, 4) : [];
  if (!avgs.length && !lastLine.length) return null;
  return (
    <div className="today-form">
      {avgs.length > 0 && (
        <div className="today-line">
          <span className="today-cat">Last {recent.length} games · avg</span>
          <div className="tl-stats">
            {avgs.map((s) => (
              <span key={s.label}>
                <b>{s.value}</b> {s.label}
              </span>
            ))}
          </div>
        </div>
      )}
      {lastLine.length > 0 && (
        <div className="today-line">
          <span className="today-cat">
            Last game · {formatGameDate(last.game.date)} {last.game.atVs} {last.game.opponent?.abbreviation}
            {last.game.result ? ` · ${last.game.result} ${last.game.score ?? ""}` : ""}
          </span>
          <div className="tl-stats">
            {lastLine.map((s) => (
              <span key={s.label}>
                <b>{s.value}</b> {s.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Standard, half-PPR and PPR fantasy points for a football player's game so far (updates live). */
export function FantasyLine({ stats, live }: { stats: TodayGame["stats"]; live?: boolean }) {
  const pts = fantasyPoints(stats);
  if (!pts) return null;
  return (
    <div
      className={`fantasy-line ${live ? "live" : ""}`}
      title="Fantasy points: 1 per 25 pass yds, 4 per pass TD, -2 per INT, 1 per 10 rush/rec yds, 6 per TD, -2 per fumble lost; Half adds 0.5 and PPR 1 per catch"
    >
      <span className="fantasy-label">
        {live && <span className="live-dot" aria-hidden />}
        Fantasy{live ? " · live" : ""}
      </span>
      {(
        [
          ["STD", pts.standard],
          ["HALF", pts.half],
          ["PPR", pts.ppr],
        ] as const
      ).map(([label, v]) => (
        <span key={label}>
          {/* Keyed by value so it flashes each time the number changes. */}
          <b key={v} className="fantasy-val">
            {v.toFixed(1)}
          </b>{" "}
          {label}
        </span>
      ))}
    </div>
  );
}

function PlayerTimeline({
  group,
  finals,
  live = false,
  liveGame,
  compact = false,
}: {
  group: PlayerGroup;
  /** The game this player is in right now, if any (compact rows show it instead of the last final). */
  liveGame?: TodayGame;
  /** Compact layout: one slim row with the latest game; tap to open the full card. */
  compact?: boolean;
  /** This player's games that finished in the last 18 hours, newest first. */
  finals: TodayGame[];
  live?: boolean;
}) {
  const [tab, setTab] = useState<"previous" | "upcoming">("previous");
  const [open, setOpen] = useState(false);
  const { player, games } = group;
  const latestDate = [finals[0]?.date, games[0]?.date]
    .filter((d): d is string => !!d)
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  const meta = [
    player.position,
    player.team?.abbreviation,
    leagueLabel(player.league),
  ]
    .filter(Boolean)
    .join(" · ");
  const panelId = `pt-${player.league}-${player.id}`;
  const [expanded, setExpanded] = useState(false);
  const hurt = hurtLabel(group, liveGame ?? finals[0]);

  if (compact && !expanded) {
    return (
      <CompactTimeline
        player={player}
        meta={meta}
        live={live}
        hurt={hurt}
        final={liveGame ?? finals[0]}
        last={games[0]}
        onExpand={() => setExpanded(true)}
      />
    );
  }

  return (
    <section
      className={`pt-card ${hurt ? `injured-${hurt.severity}` : ""}`}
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
              {hurt && <span className={`name-inj ${hurt.severity}`} title={hurt.detail}>{hurt.label}</span>}
              {live && <span className="live-badge">LIVE</span>}
            </strong>
            <span className="muted small">
              {meta}
              {latestDate && ` · played ${timeAgo(latestDate)}`}
            </span>
          </span>
        </Link>
        {compact ? (
          <button className="btn small ghost pt-profile" onClick={() => setExpanded(false)} aria-label="Collapse">
            Less ▴
          </button>
        ) : (
          <Link href={playerHref(player)} className="btn small ghost pt-profile">
            Full profile →
          </Link>
        )}
      </header>
      {hurt && (
        <div className={`today-injury ${hurt.severity}`}>
          <span aria-hidden>{hurt.severity === "out" ? "⛔" : "⚠️"}</span>
          <span>
            <b>{hurt.label}</b>
            {hurt.detail ? ` · ${hurt.detail}` : ""}
          </span>
        </div>
      )}

      <div
        className="pt-tabs"
        role="tablist"
        aria-label={`${player.name} games`}
      >
        {(["previous", "upcoming"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            aria-controls={panelId}
            className={tab === t ? "active" : ""}
            onClick={() => {
              setTab(t);
              setOpen(false);
            }}
          >
            {t === "previous" ? "Previous" : "Upcoming"}
          </button>
        ))}
      </div>

      <div id={panelId} role="tabpanel">
        {tab === "previous" ? (
          <PreviousGames
            player={player}
            games={games}
            finals={finals}
            open={open}
            onToggle={() => setOpen((o) => !o)}
          />
        ) : (
          <UpcomingGames
            player={player}
            open={open}
            onToggle={() => setOpen((o) => !o)}
          />
        )}
      </div>
    </section>
  );
}

/** Compact layout: one slim card per player with their latest game. Tap to open the full card. */
function CompactTimeline({
  player,
  meta,
  live,
  final,
  last,
  hurt,
  onExpand,
}: {
  player: PlayerSummary;
  meta: string;
  live: boolean;
  final?: TodayGame;
  last?: TimelineEvent;
  hurt?: Hurt;
  onExpand: () => void;
}) {
  // Today's final carries the freshest line; otherwise the newest game-log entry.
  const mine = final?.competitors.find((c) => c.id === final.teamId);
  const opp = final?.competitors.find((c) => c.id !== final.teamId);
  const inGame = final?.state === "in";
  const result = inGame ? `${mine?.score ?? ""}-${opp?.score ?? ""}` : final ? (mine?.winner == null ? "" : mine.winner ? "W" : "L") : (last?.game.result ?? "");
  const when = inGame ? final.statusText : final ? formatGameDate(final.date) : last ? formatGameDate(last.game.date) : "";
  const vs = final ? `${mine?.homeAway === "away" ? "@" : "vs"} ${opp?.abbreviation ?? ""}` : last ? `${last.game.atVs} ${last.game.opponent?.abbreviation ?? ""}` : "";
  const fantasy = player.sport === "football" && final ? fantasyPoints(final.stats) : undefined;
  // Today's game, when there is one, even with no stats yet: never last week's line next to today's score.
  const stats = final
    ? final.stats[0]
      ? liveLine(final.stats[0].labels, final.stats[0].values, 4)
      : []
    : last
      ? boxScore(last.labels, last.game.values, 4)
      : [];
  return (
    <section
      className={`pt-card pt-compact ${hurt ? `injured-${hurt.severity}` : ""}`}
      style={{ borderLeftColor: hurt ? `var(--${hurt.severity === "out" ? "loss" : "warn"})` : player.team?.color ? `#${player.team.color}` : undefined }}
    >
      <Link href={playerHref(player)} className="pt-compact-avatar" aria-label={`${player.name} profile`}>
        <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={36} />
      </Link>
      <button className="slim-body pt-compact-game" onClick={onExpand} aria-label={`Show ${player.name}'s games`}>
        <span className="slim-top">
          <strong>{player.name}</strong>
          {hurt && <span className={`name-inj ${hurt.severity}`} title={hurt.detail}>{hurt.label}</span>}
          {live && <span className="live-badge">LIVE</span>}
          <span className="muted">{meta}</span>
        </span>
        <span className="slim-line">
          {when ? (
            <>
              <b className={result === "W" ? "win-text" : result === "L" ? "loss-text" : ""}>{result || "–"}</b>
              <span className="muted">
                {when} {vs}
              </span>
            </>
          ) : (
            <span className="muted">No recent games</span>
          )}
        </span>
        {/* Fantasy first, so it's the part that stays visible on a narrow phone. */}
        {when && (fantasy || stats.length > 0) && (
          <span className="slim-line slim-stats">
            {fantasy && (
              <span className={`slim-fantasy ${inGame ? "live" : ""}`} title="Fantasy points: Standard / PPR">
                <b key={`s${fantasy.standard}`}>{fantasy.standard.toFixed(1)}</b> <small>STD</small>{" "}
                <b key={`p${fantasy.ppr}`}>{fantasy.ppr.toFixed(1)}</b> <small>PPR</small>
              </span>
            )}
            {stats.map((s) => (
              <span key={s.label}>
                <b>{s.value}</b> <small>{s.label}</small>
              </span>
            ))}
          </span>
        )}
      </button>
      <button className="pt-compact-more" onClick={onExpand} aria-label={`Show ${player.name}'s games`}>
        ▾
      </button>
    </section>
  );
}

function MoreToggle({
  count,
  open,
  onToggle,
}: {
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  if (count <= 1) return null;
  return (
    <button className="pt-toggle" aria-expanded={open} onClick={onToggle}>
      {open ? "Show less" : `Show all ${count} games`}
      <span className={`chev ${open ? "up" : ""}`} aria-hidden>
        ▾
      </span>
    </button>
  );
}

/**
 * Past games with their closing lines (fetched for the rows on screen only). Games that
 * finished in the last 18 hours come first as full score cards; they carry their own lines
 * and stand in for the same game in the game log.
 */
function PreviousGames({
  player,
  games,
  finals,
  open,
  onToggle,
}: {
  player: PlayerSummary;
  games: TimelineEvent[];
  finals: TodayGame[];
  open: boolean;
  onToggle: () => void;
}) {
  const finalIds = new Set(finals.map((g) => g.eventId));
  const older = games.filter((e) => !finalIds.has(e.game.eventId));
  const total = finals.length + older.length;
  // Collapsed: just the newest game (today's final when there is one).
  const visible = open ? older : finals.length ? [] : older.slice(0, 1);
  const ids = visible.map((e) => e.game.eventId);
  const lines = useAsync(
    () =>
      ids.length
        ? api.lines(player.sport, player.league, ids)
        : Promise.resolve([]),
    [player.sport, player.league, ids.join(",")],
    { keepPrevious: true },
  );
  if (!total) return <p className="muted small pt-empty">No recent games.</p>;
  const byId = new Map((lines.data ?? []).map((l) => [l.eventId, l]));
  return (
    <>
      <ol className="pt-games">
        {(open ? finals : finals.slice(0, 1)).map((g) => (
          <li key={g.id}>
            <TodayCard g={g} showPlayer={false} />
          </li>
        ))}
        {visible.map((e) => (
          <GameRow key={e.id} e={e} lines={byId.get(e.game.eventId)} />
        ))}
      </ol>
      <MoreToggle count={total} open={open} onToggle={onToggle} />
    </>
  );
}

/** The team's next games (loaded when the tab opens), with lines where books have posted them. */
function UpcomingGames({
  player,
  open,
  onToggle,
}: {
  player: PlayerSummary;
  open: boolean;
  onToggle: () => void;
}) {
  const upcoming = useAsync(
    () => api.upcoming(player),
    [player.sport, player.league, player.id],
  );
  if (upcoming.error)
    return (
      <p className="muted small pt-empty">
        Couldn&apos;t load the schedule: {upcoming.error.message}
      </p>
    );
  if (!upcoming.data)
    return <p className="muted small pt-empty">Loading schedule…</p>;
  if (!upcoming.data.length)
    return <p className="muted small pt-empty">No upcoming games scheduled.</p>;
  const visible = open ? upcoming.data : upcoming.data.slice(0, 1);
  return (
    <>
      <ol className="pt-games">
        {visible.map((g) => {
          const mine = g.competitors.find((c) => c.id === g.teamId);
          const opp = g.competitors.find((c) => c.id !== g.teamId);
          const d = new Date(g.date);
          const time = g.timeValid
            ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
            : "TBD";
          return (
            <li key={g.eventId}>
              <Link
                href={gameHref(
                  {
                    sport: player.sport,
                    league: player.league,
                    eventId: g.eventId,
                  },
                  player.id,
                )}
                className="pt-game"
              >
                <span className="pt-result day">
                  <small>
                    {d.toLocaleDateString([], { weekday: "short" })}
                  </small>
                  {d.getDate()}
                </span>
                <div className="pt-game-body">
                  <span className="small">
                    <b>
                      {d.toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                      })}{" "}
                      · {time}
                    </b>{" "}
                    · {mine?.homeAway === "away" ? "@" : "vs"}{" "}
                    <TeamLogo src={opp?.logo} alt="" size={16} />{" "}
                    {opp?.abbreviation}
                  </span>
                  <span className="muted small">
                    {[g.broadcast, g.venue].filter(Boolean).join(" · ")}
                  </span>
                  {g.odds ? (
                    <BetLine
                      game={{
                        state: "pre",
                        competitors: g.competitors,
                        odds: g.odds,
                      }}
                    />
                  ) : (
                    <span className="muted small bet-none">
                      Lines not posted yet
                    </span>
                  )}
                </div>
                <span className="pt-go" aria-hidden>
                  ›
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <MoreToggle
        count={upcoming.data.length}
        open={open}
        onToggle={onToggle}
      />
    </>
  );
}

function GameRow({ e, lines }: { e: TimelineEvent; lines?: GameLines }) {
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
          {lines?.odds && <BetLine game={lines} />}
        </div>
        <span className="pt-go" aria-hidden>
          ›
        </span>
      </Link>
    </li>
  );
}
