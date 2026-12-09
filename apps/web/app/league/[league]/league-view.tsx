"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { findLeague, groupByDay, type Bracket, type BracketMatchup, type ScoreboardGame, type Standings } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { TeamLogo } from "@/components/Avatar";
import { BetLine } from "@/components/BetLine";
import { ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { gameHref, leagueHref, teamHref } from "@/lib/links";

type Tab = "standings" | "schedule";

/** A league: standings (with any knockout bracket on top) or the month's schedule. */
export function LeagueView() {
  const { league: key } = useParams<{ league: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const league = findLeague(key);
  const tab: Tab = search.get("tab") === "schedule" ? "schedule" : "standings";
  useEffect(() => {
    if (league) document.title = `${league.short} ${tab === "schedule" ? "schedule" : "standings"} · StatLine`;
  }, [league, tab]);
  if (!league) return <ErrorState error="Unknown league" />;
  return (
    <article className="league-page">
      <button className="link back-link" onClick={() => (window.history.length > 1 ? router.back() : router.push("/games"))}>
        ← Back
      </button>
      <h1>{league.short}</h1>
      <div className="seg" role="tablist" aria-label="View">
        {(["standings", "schedule"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "active" : ""} onClick={() => router.replace(leagueHref(league.key, t))}>
            {t === "standings" ? "Standings" : "Schedule"}
          </button>
        ))}
      </div>
      {tab === "standings" ? <StandingsTab league={league.key} /> : <ScheduleTab league={league.key} sport={league.sport} />}
    </article>
  );
}

// ---------------------------------------------------------------- standings + brackets

function StandingsTab({ league }: { league: string }) {
  const table = useAsync(() => api.standings(league), [league]);
  const brackets = useAsync(() => api.brackets(league), [league]);
  return (
    <>
      {(brackets.data ?? []).map((b) => (
        <BracketCard key={b.name} b={b} league={league} />
      ))}
      {table.error ? <ErrorState error={table.error} onRetry={table.reload} /> : !table.data ? <Spinner label="Loading standings" /> : <StandingsTables d={table.data} />}
    </>
  );
}

function StandingsTables({ d }: { d: Standings }) {
  return (
    <>
      {d.groups.map((g) => (
        <section key={g.name} className="card">
          <h3 className="st-group">{g.name}</h3>
          <div className="st-scroll">
          <table className="st-table">
            <thead>
              <tr>
                <th className="st-team" />
                {d.columns.map((c, ci) => (
                  <th key={c.key} className={ci === d.columns.length - 1 ? "st-pin" : ""}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r, i) => (
                <tr key={r.team.id}>
                  <td className="st-team">
                    <Link href={teamHref(d.league, r.team.id)}>
                      <span className="st-seed">{r.seed ?? i + 1}</span>
                      <TeamLogo src={r.team.logo} alt="" size={20} />
                      <span>{r.team.name}</span>
                      {r.clinch && <small className="dim">{r.clinch}</small>}
                    </Link>
                  </td>
                  {d.columns.map((c, ci) => (
                    <td
                      key={c.key}
                      className={`${ci === d.columns.length - 1 ? "st-pin" : ""} ${c.key === "streak" ? (r.stats[c.key]?.startsWith("W") ? "win" : r.stats[c.key]?.startsWith("L") ? "loss" : "") : ""}`}
                    >
                      {r.stats[c.key] || "–"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      ))}
      {d.groups.some((g) => g.rows.some((r) => r.clinch)) && (
        <p className="dim small" style={{ textAlign: "center" }}>
          Letters after a team mark a clinched spot (x playoffs, y division, z best record, e eliminated).
        </p>
      )}
    </>
  );
}

function BracketCard({ b, league }: { b: Bracket; league: string }) {
  return (
    <section className="card">
      <h2 className="fold-title">{b.name}</h2>
      {b.groups.map((g, gi) => (
        <div key={g.name ?? `final-${gi}`}>
          {b.groups.length > 1 && <h3 className="section-title">{g.name ?? "Finals"}</h3>}
          <div className="bracket-scroll">
            {g.rounds.map((r) => (
              <div key={r.name} className="bracket-round">
                <h4>{r.name}</h4>
                <div className="bracket-col">
                  {r.matchups.map((m) => (
                    <Matchup key={m.id} m={m} league={league} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function Matchup({ m, league }: { m: BracketMatchup; league: string }) {
  const last = m.games[m.games.length - 1];
  const sport = findLeague(league)?.sport ?? "";
  const live = m.games.some((g) => g.state === "in");
  return (
    <Link href={gameHref({ sport, league, eventId: last.eventId })} className={`matchup ${live ? "live" : ""}`}>
      {m.teams.map((t) => (
        <span key={t.id ?? t.abbreviation} className={`matchup-team ${m.winnerId === t.id ? "won" : m.winnerId ? "lost" : ""}`}>
          <TeamLogo src={t.logo} alt="" size={18} />
          <span>{t.abbreviation ?? t.shortName ?? "TBD"}</span>
          <b>{m.wins ? (m.wins[t.id ?? ""] ?? 0) : (t.score ?? "")}</b>
        </span>
      ))}
      <small className={live ? "loss" : "dim"}>
        {live ? "● " : ""}
        {m.summary ?? (last.state === "pre" ? new Date(last.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : last.statusText)}
      </small>
    </Link>
  );
}

// ---------------------------------------------------------------- schedule

function monthKey(d: Date) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function ScheduleTab({ league, sport }: { league: string; sport: string }) {
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [earlier, setEarlier] = useState(false);
  const games = useAsync(() => api.leagueMonth(league, month), [league, month], { keepPrevious: true });
  const shift = (by: number) => {
    setMonth(monthKey(new Date(+month.slice(0, 4), +month.slice(4) - 1 + by, 1)));
    setEarlier(false);
  };
  const label = new Date(+month.slice(0, 4), +month.slice(4) - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const isNow = month === monthKey(new Date());
  // This month opens on today; earlier days fold behind a button.
  const { days, hidden } = useMemo(() => {
    const all = groupByDay(games.data ?? []);
    if (!isNow || earlier) return { days: all, hidden: 0 };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const from = all.findIndex((d) => new Date(d.items[0].date).getTime() >= today.getTime());
    return from <= 0 ? { days: all, hidden: 0 } : { days: all.slice(from), hidden: from };
  }, [games.data, isNow, earlier]);

  return (
    <>
      <div className="month-nav">
        <button className="btn ghost small" onClick={() => shift(-1)} aria-label="Previous month">
          ‹
        </button>
        <strong>{label}</strong>
        <button className="btn ghost small" onClick={() => shift(1)} aria-label="Next month">
          ›
        </button>
      </div>
      {games.error ? (
        <ErrorState error={games.error} onRetry={games.reload} />
      ) : !games.data ? (
        <Spinner label="Loading schedule" />
      ) : !games.data.length ? (
        <p className="muted" style={{ textAlign: "center" }}>
          No games this month.
        </p>
      ) : (
        <>
          {hidden > 0 && (
            <button className="btn ghost small" onClick={() => setEarlier(true)}>
              Show earlier this month ({hidden} days)
            </button>
          )}
          {days.map((d) => (
            <section key={d.day} className="card sched-day">
              <h3 className="section-title">{d.day}</h3>
              {d.items.map((g) => (
                <ScheduleRow key={g.id} g={g} sport={sport} />
              ))}
            </section>
          ))}
        </>
      )}
    </>
  );
}

function ScheduleRow({ g, sport }: { g: ScoreboardGame; sport: string }) {
  const away = g.competitors.find((x) => x.homeAway === "away") ?? g.competitors[0];
  const home = g.competitors.find((x) => x.homeAway === "home") ?? g.competitors[1];
  const side = (t?: ScoreboardGame["competitors"][number]) =>
    t && (
      <span className={`lg-team ${g.state === "post" && t.winner === false ? "lost" : ""}`}>
        <TeamLogo src={t.logo} alt="" size={20} />
        <strong>{t.name ?? t.abbreviation}</strong>
        {/* Upcoming / live: today's record. Final: the record that game left them with, after the score. */}
        {t.record && g.state !== "post" && <small className="dim">{t.record}</small>}
        <span className="lg-fill" />
        {g.state !== "pre" && <b>{t.score}</b>}
        {t.record && g.state === "post" && <small className="dim lg-rec">{t.record}</small>}
      </span>
    );
  return (
    <Link href={gameHref({ sport, league: g.league, eventId: g.eventId })} className="lg-row">
      <span className="lg-teams">
        {side(away)}
        {side(home)}
        {g.odds && <BetLine game={{ state: g.state, competitors: g.competitors, odds: g.odds }} />}
        {g.broadcast && g.state !== "post" && (
          <small className="muted">
            Watch: <span className="lg-tv">{g.broadcast}</span>
          </small>
        )}
        {g.note && <small className="dim lg-note">{g.note}</small>}
      </span>
      <span className="lg-when">
        <span className={g.state === "in" ? "loss" : "muted"}>
          {g.state === "in" ? "● " : ""}
          {g.state === "pre" ? new Date(g.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : g.statusText}
        </span>
      </span>
    </Link>
  );
}
