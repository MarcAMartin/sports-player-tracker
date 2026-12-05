"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LEAGUES, SPORT_EMOJI } from "@player-radar/shared";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { ScoreCard, sortGames, trackedByTeam, trackedIn, ymd } from "@/components/ScoreCard";
import { Empty, ErrorState, SkeletonCards } from "@/components/States";
import { InjuryStrip } from "@/components/InjuryStrip";
import { api } from "@/lib/api";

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
  useEffect(() => {
    if (!isToday) return;
    const id = setInterval(reload, anyLive ? 30_000 : 120_000);
    return () => clearInterval(id);
  }, [isToday, anyLive, reload]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const g of games) c[g.league] = (c[g.league] ?? 0) + 1;
    return c;
  }, [games]);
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
        <div>
          <h1>Games</h1>
          <p className="muted">Every game {isToday ? "today" : `on ${day.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}`}, across the leagues StatLine covers. Tap one for the box score.</p>
        </div>
      </section>

      <DateStrip day={day} today={today} onPick={setDay} />

      <div className="chip-row scores-sports" role="group" aria-label="League">
        <button className={`chip ${league === "" ? "active" : ""}`} aria-pressed={league === ""} onClick={() => setLeague("")}>
          All {games.length > 0 && <span className="chip-count">{games.length}</span>}
        </button>
        {/* Leagues playing that day in priority order; ones with no games at the end. */}
        {[...ORDERED].sort((a, b) => Number(!counts[a.key]) - Number(!counts[b.key])).map((l) => (
          <button key={l.key} className={`chip ${league === l.key ? "active" : ""}`} aria-pressed={league === l.key} onClick={() => setLeague(l.key)} disabled={!counts[l.key] && league !== l.key && !!board.data} title={l.name}>
            <span aria-hidden>{SPORT_EMOJI[l.sport]}</span> {l.short}
            {counts[l.key] ? <span className="chip-count">{counts[l.key]}</span> : null}
          </button>
        ))}
      </div>

      {board.error && !board.data ? (
        <ErrorState error={board.error} onRetry={reload} />
      ) : board.loading && !board.data ? (
        <SkeletonCards count={6} />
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
          {groups.map(({ league, games: list }) => (
            <section key={league.key} className="tl-section">
              <h2 className="tl-section-title">
                {league.short} <span className="muted">· {list.length}</span>
              </h2>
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

/** Horizontally scrolling days around the picked one, with arrows to step a day. */
function DateStrip({ day, today, onPick }: { day: Date; today: Date; onPick: (d: Date) => void }) {
  const days = Array.from({ length: 21 }, (_, i) => addDays(day, i - 10));
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>(".active");
    el?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [day]);
  const isToday = day.getTime() === today.getTime();
  return (
    <div className="date-strip">
      <button className="date-step" onClick={() => onPick(addDays(day, -1))} aria-label="Previous day">
        ‹
      </button>
      <div className="date-days" ref={strip}>
        {days.map((d) => {
          const { top, bottom } = dayLabel(d, today);
          const active = d.getTime() === day.getTime();
          return (
            <button key={d.getTime()} className={`date-day ${active ? "active" : ""} ${d.getTime() === today.getTime() ? "today" : ""}`} aria-pressed={active} onClick={() => onPick(d)}>
              <span>{top}</span>
              <small>{bottom}</small>
            </button>
          );
        })}
      </div>
      <button className="date-step" onClick={() => onPick(addDays(day, 1))} aria-label="Next day">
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
