"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LEAGUES, SPORT_EMOJI, hasConferences, orderLeagues, type ScoreboardGame } from "@player-radar/shared";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { ScoreCard, sortGames, trackedByTeam, trackedIn, ymd } from "@/components/ScoreCard";
import { Empty, ErrorState, Spinner } from "@/components/States";
import { InjuryStrip } from "@/components/InjuryStrip";
import { api } from "@/lib/api";
import { RefreshNote } from "@/components/RefreshNote";
import Link from "next/link";
import { leagueHref } from "@/lib/links";
import { LeagueSettings } from "@/components/LeagueSettings";
import { useHiddenLeagues, useLeagueOrder } from "@/lib/use-hidden-leagues";

const LEAGUE_KEY = "statline.games.league";
/** League order on the Games page: the big four first, soccer last. */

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
  // Leagues turned off with the cog don't show up anywhere on this page.
  const hidden = useHiddenLeagues();
  const order = useLeagueOrder();
  // Every league in the viewer's order (cog), then the ones they left on.
  const ordered = useMemo(() => orderLeagues(order), [order]);
  const visible = useMemo(() => ordered.filter((l) => !hidden.includes(l.key)), [ordered, hidden]);
  const games = useMemo(() => (board.data ?? []).filter((g) => !hidden.includes(g.league)), [board.data, hidden]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the picked league was just hidden
    if (league && hidden.includes(league)) setLeague("");
  }, [hidden, league]);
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
  const chips = visible.map((l) => ({ l, active: !!counts[l.key] || !!days?.[l.key]?.some((d) => d >= ymd(today) && d <= soon) || !days })).sort(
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
  // College: conference names (from the standings) tag each card, and a picked college league filters by conference or the Top 25.
  const colleges = useMemo(() => [...new Set(games.filter((g) => hasConferences(g.league) && (!league || g.league === league)).map((g) => g.league))].sort().join(","), [games, league]);
  const confTables = useAsync(
    () => (colleges ? Promise.all(colleges.split(",").map((k) => api.standings(k).then((d) => [k, d.conferences ?? []] as const).catch(() => [k, []] as const))) : Promise.resolve([])),
    [colleges],
    { keepPrevious: true },
  );
  const confName = useMemo(() => {
    const m = new Map<string, string>();
    for (const [k, list] of confTables.data ?? []) for (const cf of list) m.set(`${k}:${cf.id}`, cf.short);
    return m;
  }, [confTables.data]);
  const tagFor = (g: ScoreboardGame) => {
    if (!hasConferences(g.league)) return undefined;
    const names = [...new Set(g.competitors.map((t) => (t.conferenceId ? confName.get(`${g.league}:${t.conferenceId}`) : undefined)).filter(Boolean))];
    return names.length ? names.join(" vs ") : undefined;
  };
  const [conf, setConf] = useState<{ league: string; key: string }>({ league: "", key: "" });
  const confKey = conf.league === league ? conf.key : "";
  const leagueGames = games.filter((g) => !league || g.league === league);
  // Every conference, with how many games it has on the picked day (0 = greyed; picking it jumps to its next game day).
  const confList = (() => {
    if (!hasConferences(league)) return [];
    const list = (confTables.data ?? []).find(([k]) => k === league)?.[1] ?? [];
    const count = (id: string) => leagueGames.filter((g) => g.competitors.some((t) => t.conferenceId === id)).length;
    return list.map((cf) => ({ ...cf, n: count(cf.id) }));
  })();
  const rankedCount = leagueGames.filter((g) => g.competitors.some((t) => !!t.rank && t.rank <= 25)).length;
  const [jumping, setJumping] = useState(false);
  const pickConf = async (key: string, n: number) => {
    setConf({ league, key });
    if (!key || n > 0) return;
    // Nothing that day: go to the next day this conference (or a ranked team) plays, looking two months ahead.
    setJumping(true);
    try {
      const mk = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
      const months = [mk(day), mk(new Date(day.getFullYear(), day.getMonth() + 1, 1))];
      const lists = await Promise.all(months.map((m) => api.leagueMonth(league, m).catch(() => [] as ScoreboardGame[])));
      const after = ymd(addDays(day, 1));
      const next = lists
        .flat()
        .filter((g) => g.competitors.some((t) => (key === "top25" ? !!t.rank && t.rank <= 25 : t.conferenceId === key)))
        .map((g) => ymd(new Date(g.date)))
        .filter((d) => d >= after)
        .sort()[0];
      if (next) setDay(new Date(+next.slice(0, 4), +next.slice(4, 6) - 1, +next.slice(6, 8)));
    } finally {
      setJumping(false);
    }
  };
  const shown = leagueGames.filter((g) => !confKey || g.competitors.some((t) => (confKey === "top25" ? !!t.rank && t.rank <= 25 : t.conferenceId === confKey)));
  const groups = visible.map((l) => ({ league: l, games: sortGames(shown.filter((g) => g.league === l.key)) })).filter((x) => x.games.length);
  const liveCount = shown.filter((g) => g.state === "in").length;
  // The day's headlines (injuries first) for each league on screen; today only.
  const leagueKeys = groups.map((x) => x.league.key).join(",");
  const injuries = useAsync(() => (isToday && leagueKeys ? api.injuries(leagueKeys.split(",")) : Promise.resolve([])), [isToday, leagueKeys], { keepPrevious: true });

  return (
    <div className="scores">
      <section className="page-head">
        <div className="games-head">
          <div className="games-title-row">
            <h1 className="games-title">
              Games <span className="games-title-sub">– Find Players To Track</span>
            </h1>
            <LeagueSettings />
          </div>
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

      {hasConferences(league) && confList.length > 0 && (
        <ConferenceFilter value={confKey} options={confList} ranked={rankedCount} college={league.includes("college")} onPick={pickConf} busy={jumping} />
      )}

      {board.error && !board.data ? (
        <ErrorState error={board.error} onRetry={reload} />
      ) : board.loading && !board.data ? (
        <Spinner label="Loading games" shape="blocks" />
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
                  <ScoreCard key={g.id} g={g} tracked={trackedIn(g, byTeam)} tag={tagFor(g)} />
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

/** College conference picker (like the Tracker's filter): conferences playing that day look live; the rest are greyed and jump to their next game day. */
function ConferenceFilter({
  value,
  options,
  ranked,
  college,
  onPick,
  busy,
}: {
  value: string;
  options: { id: string; short: string; name: string; n: number }[];
  ranked: number;
  /** College: conferences and a Top 25. Double-A: its three leagues. */
  college: boolean;
  onPick: (key: string, n: number) => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = !value ? (college ? "All conferences" : "All leagues") : value === "top25" ? "Top 25" : (options.find((o) => o.id === value)?.short ?? "Conference");
  const pick = (key: string, n: number) => {
    setOpen(false);
    onPick(key, n);
  };
  const sorted = [...options].sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || a.short.localeCompare(b.short));
  return (
    <div className={`filter-bar ${open ? "open" : ""}`}>
      <div className="filter-toggle-row">
        <button className={`filter-toggle ${value || open ? "on" : ""}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          {label}
          <span className="filter-chev" aria-hidden>
            ›
          </span>
        </button>
        {busy && <span className="muted small">Finding the next game…</span>}
        {value && (
          <button className="link small" onClick={() => pick("", 1)}>
            Clear
          </button>
        )}
      </div>
      {open && (
        <div className="filter-panel">
          <p className="muted small">Greyed out: no games this day. Pick one to jump to its next game day.</p>
          <div className="conf-chips">
            <button className={`chip ${!value ? "active" : ""}`} onClick={() => pick("", 1)}>
              All (games this day)
            </button>
            {college && (
              <button className={`chip ${value === "top25" ? "active" : ""} ${ranked ? "" : "idle"}`} onClick={() => pick("top25", ranked)}>
                Top 25 {ranked > 0 && <span className="chip-count">{ranked}</span>}
              </button>
            )}
            {sorted.map((o) => (
              <button key={o.id} title={o.name} className={`chip ${value === o.id ? "active" : ""} ${o.n ? "" : "idle"}`} onClick={() => pick(o.id, o.n)}>
                {o.short} {o.n > 0 && <span className="chip-count">{o.n}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
