"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LEAGUES, SPORT_EMOJI } from "@player-radar/shared";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { ScoreCard, sortGames, trackedByTeam, trackedIn, ymd } from "@/components/ScoreCard";
import { Empty, ErrorState, LogoLoader } from "@/components/States";
import { InjuryStrip } from "@/components/InjuryStrip";
import { api } from "@/lib/api";
import { RefreshNote } from "@/components/RefreshNote";
import Link from "next/link";
import { leagueHref } from "@/lib/links";

const LEAGUE_KEY = "statline.games.league";
/** League order on the Games page: the big four first, soccer last. */
const PRIORITY = ["nba", "nfl", "mlb", "nhl", "wnba", "college-football", "mens-college-basketball", "womens-college-basketball", "eng.1", "usa.1"];
const ORDERED = [...LEAGUES].sort((a, b) => (PRIORITY.indexOf(a.key) + 1 || 99) - (PRIORITY.indexOf(b.key) + 1 || 99));

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function dayLabel(d: Date, today: Date): { top: string; bottom: string } {
  const diff = Math.round((midnight(d).getTime() - today.getTime()) / 86_400_000);
  const top = diff === 0 ? "Today" : diff === -1 ? "Yesterday" : diff === 1 ? "Tomorrow" : d.toLocaleDateString([], { weekday: "short" });
  return { top, bottom: d.toLocaleDateString([], { month: "short", day: "numeric" }) };
}

/** Every game on a day, across leagues: pick a date, filter by league. */
export function ScoresView() {
  const [today, setToday] = useState(() => midnight(new Date()));
  const [day, setDay] = useState(today);
  const [league, setLeagueState] = useState<string>("");
  const { entries } = useWatchlist();

  // Roll "today" over at midnight; remember the league filter.
  useEffect(() => {
    const id = setInterval(() => setToday(midnight(new Date())), 60_000);
    try {
      const saved = localStorage.getItem(LEAGUE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount (no localStorage on the server)
      if (saved && LEAGUES.some((l) => l.key === saved)) setLeagueState(saved);
    } catch {}
    return () => clearInterval(id);
  }, []);
  const gameDays = useAsync(() => api.gameDays(), [], { keepPrevious: true });
  const setLeague = (key: string) => {
    setLeagueState(key);
    try {
      localStorage.setItem(LEAGUE_KEY, key);
    } catch {}
  };

  const date = ymd(day);
  const board = useAsync(() => api.scoreboard(date), [date], { keepPrevious: false });
  const games = useMemo(() => board.data ?? [], [board.data]);
  const isToday = day.getTime() === today.getTime();
  const anyLive = games.some((g) => g.state === "in");
  const { reload } = board;
  const every = isToday ? (anyLive ? 30_000 : 120_000) : null;
  useEffect(() => {
    if (!every) return;
    const id = setInterval(() => document.visibilityState === "visible" && reload(), every);
    return () => clearInterval(id);
  }, [every, reload]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const g of games) c[g.league] = (c[g.league] ?? 0) + 1;
    return c;
  }, [games]);
  // In season = plays on the picked day or within the next two weeks.
  const days = gameDays.data;
  const soon = ymd(addDays(today, 14));
  const chips = ORDERED.map((l) => ({ l, active: !!counts[l.key] || !!days?.[l.key]?.some((d) => d >= ymd(today) && d <= soon) || !days })).sort(
    (a, b) => Number(!a.active) - Number(!b.active),
  );
  // Switching sport goes back to today, or the sport's next game day when it has none today.
  const pickLeague = (key: string) => {
    setLeague(key);
    if (key === league) return;
    const next = key ? days?.[key]?.find((d) => d >= ymd(today)) : undefined;
    setDay(next ? new Date(+next.slice(0, 4), +next.slice(4, 6) - 1, +next.slice(6, 8)) : today);
  };
  // With a sport picked, the days it doesn't play are greyed out in the date strip.
  const playDays = league && days?.[league] ? new Set(days[league]) : undefined;
  // A filtered league with no games on the shown day falls back to All, so the page is never empty
  // by accident. The one exception: a remembered league opens on its next game day (once per visit).
  const autoJumped = useRef(false);
  useEffect(() => {
    if (!league || !board.data || counts[league]) return;
    if (!autoJumped.current && date === ymd(today)) {
      if (!days) return; // wait for the game days before deciding
      autoJumped.current = true;
      const next = days[league]?.find((d) => d > date && d <= soon);
      if (next) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time jump once the data is in
        setDay(new Date(+next.slice(0, 4), +next.slice(4, 6) - 1, +next.slice(6, 8)));
        return;
      }
    }
    setLeague("");
  }, [league, board.data, days, date, today, counts, soon]);
  // Keep the picked chip on screen (the row scrolls sideways on phones).
  const chipRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    chipRow.current?.querySelector<HTMLElement>(".chip.active")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [league]);
  const byTeam = useMemo(() => trackedByTeam(entries), [entries]);
  const shown = games.filter((g) => !league || g.league === league);
  const groups = ORDERED.map((l) => ({ league: l, games: sortGames(shown.filter((g) => g.league === l.key)) })).filter((x) => x.games.length);
  const liveCount = shown.filter((g) => g.state === "in").length;
  // The day's headlines (injuries first) for each league on screen; today only.
  const leagueKeys = groups.map((x) => x.league.key).join(",");
  const injuries = useAsync(() => (isToday && leagueKeys ? api.injuries(leagueKeys.split(",")) : Promise.resolve([])), [isToday, leagueKeys], { keepPrevious: true });

  return (
    <div className="scores">
      <section className="page-head">
        <div className="games-head">
          <h1 className="games-title">
            Games <span className="games-title-sub">– Find Players To Track</span>
          </h1>
          <p className="muted">Every game {isToday ? "today" : `on ${day.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}`}, across the leagues StatLine covers. Tap one for the box score.</p>
        </div>
      </section>

      <DateStrip day={day} today={today} onPick={setDay} playDays={playDays} />

      <div className="chip-row scores-sports" ref={chipRow} role="group" aria-label="League">
        <button className={`chip ${league === "" ? "active" : ""}`} aria-pressed={league === ""} onClick={() => pickLeague("")}>
          All {games.length > 0 && <span className="chip-count">{games.length}</span>}
        </button>
        {/* In-season leagues always in priority order (greyed on days they don't play); off-season ones last. */}
        {chips.map(({ l, active }) => {
          const has = !!counts[l.key];
          return (
            <button
              key={l.key}
              className={`chip ${league === l.key ? "active" : ""} ${has ? "" : "idle"}`}
              aria-pressed={league === l.key}
              onClick={() => pickLeague(l.key)}
              disabled={!has && !active && league !== l.key && !!board.data}
              title={has ? l.name : active ? `${l.name}: jump to the next game day` : `${l.name}: off-season`}
            >
              <span aria-hidden>{SPORT_EMOJI[l.sport]}</span> {l.short}
              {has ? <span className="chip-count">{counts[l.key]}</span> : null}
            </button>
          );
        })}
      </div>

      {board.error && !board.data ? (
        <ErrorState error={board.error} onRetry={reload} />
      ) : board.loading && !board.data ? (
        <LogoLoader />
      ) : groups.length === 0 ? (
        <Empty title={`No ${league ? `${LEAGUES.find((l) => l.key === league)?.short ?? ""} ` : ""}games ${isToday ? "today" : "this day"}`}>
          <p className="muted">Try another day{league ? " or another league" : ""}.</p>
          {league && (
            <button className="btn" onClick={() => setLeague("")}>
              Show all leagues
            </button>
          )}
        </Empty>
      ) : (
        <>
          {liveCount > 0 && (
            <p className="scores-live">
              <span className="live-dot" aria-hidden /> {liveCount} live now
            </p>
          )}
          {isToday && <RefreshNote interval={every} updatedAt={board.updatedAt} loading={board.loading && !!board.data} onRefresh={reload} />}
          {groups.map(({ league, games: list }) => (
            <section key={league.key} className="tl-section">
              <div className="lg-head">
                <h2 className="tl-section-title">
                  {league.short} <span className="muted">· {list.length}</span>
                </h2>
                {/* Links to the league page. */}
                <span className="league-links">
                  <Link href={leagueHref(league.key, "schedule")}>Schedule</Link> · <Link href={leagueHref(league.key, "standings")}>Standings</Link>
                </span>
              </div>
              <InjuryStrip items={(injuries.data ?? []).filter((n) => n.league === league.key)} />
              <div className="score-grid">
                {list.map((g) => (
                  <ScoreCard key={g.id} g={g} tracked={trackedIn(g, byTeam)} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

/** The game days are known for two weeks either side of today; outside that a day is never greyed out. */
const KNOWN_DAYS = 14;

/**
 * Horizontally scrolling days around the picked one, with arrows to step a day. `playDays` (YYYYMMDD)
 * greys out and disables the other days, and the arrows skip to the next day with games.
 */
function DateStrip({ day, today, onPick, playDays }: { day: Date; today: Date; onPick: (d: Date) => void; playDays?: Set<string> }) {
  const off = (d: Date) => {
    if (!playDays || d.getTime() === day.getTime()) return false;
    const diff = Math.round((d.getTime() - today.getTime()) / 86_400_000);
    return Math.abs(diff) <= KNOWN_DAYS && !playDays.has(ymd(d));
  };
  const step = (dir: 1 | -1) => {
    let d = addDays(day, dir);
    for (let i = 0; i < 60 && off(d); i++) d = addDays(d, dir);
    onPick(d);
  };
  const days = Array.from({ length: 21 }, (_, i) => addDays(day, i - 10));
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>(".active");
    el?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [day]);
  const isToday = day.getTime() === today.getTime();
  return (
    <div className="date-strip">
      <button className="date-step" onClick={() => step(-1)} aria-label="Previous day">
        ‹
      </button>
      <div className="date-days" ref={strip}>
        {days.map((d) => {
          const { top, bottom } = dayLabel(d, today);
          const active = d.getTime() === day.getTime();
          return (
            <button
              key={d.getTime()}
              className={`date-day ${active ? "active" : ""} ${d.getTime() === today.getTime() ? "today" : ""}`}
              aria-pressed={active}
              disabled={off(d)}
              onClick={() => onPick(d)}
            >
              <span>{top}</span>
              <small>{bottom}</small>
            </button>
          );
        })}
      </div>
      <button className="date-step" onClick={() => step(1)} aria-label="Next day">
        ›
      </button>
      {!isToday && (
        <button className="btn small ghost date-today" onClick={() => onPick(today)}>
          Today
        </button>
      )}
    </div>
  );
}
