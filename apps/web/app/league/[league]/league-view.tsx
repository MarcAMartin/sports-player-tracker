"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { findLeague, groupByDay, type Bracket, type BracketMatchup, type ScoreboardGame, type ScoreboardTeam, type Standings } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { TeamLogo } from "@/components/Avatar";
import { BetLine } from "@/components/BetLine";
import { ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { gameHref, leagueHref, teamHref } from "@/lib/links";

type Tab = "standings" | "schedule" | "brackets";

/** College filter: everything, the Top 25, or one conference (by ESPN group id). */
type Filter = "all" | "top25" | string;

const teamMatches = (f: Filter, t: ScoreboardTeam) => (f === "top25" ? !!t.rank && t.rank <= 25 : t.conferenceId === f);
const gameMatches = (f: Filter, g: { competitors: ScoreboardTeam[] }) => f === "all" || g.competitors.some((t) => teamMatches(f, t));

/** Brackets under the filter: a knockout stays whole if any of its teams match; a list of one-off games (bowls) keeps the games that match. */
function filterBrackets(list: Bracket[], f: Filter): Bracket[] {
  if (f === "all") return list;
  return list.flatMap((b) => {
    const oneRound = b.groups.length === 1 && b.groups[0].rounds.length === 1;
    if (!oneRound) return (f === "top25" ? b.ranked : b.conferenceIds?.includes(f)) ? [b] : [];
    const r = b.groups[0].rounds[0];
    const matchups = r.matchups.filter((m) => m.teams.some((t) => teamMatches(f, t)));
    return matchups.length ? [{ ...b, groups: [{ ...b.groups[0], rounds: [{ ...r, matchups }] }] }] : [];
  });
}

const TAB_LABEL: Record<Tab, string> = { standings: "Standings", schedule: "Schedule", brackets: "Brackets" };

/** A league: standings, the month's schedule, and any knockout (NBA Cup, playoffs, March Madness, bowls) in its own tab. */
export function LeagueView({ initial }: { initial?: Standings }) {
  const { league: key } = useParams<{ league: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const league = findLeague(key);
  const asked = search.get("tab");
  const tab: Tab = asked === "schedule" || asked === "brackets" ? asked : "standings";
  const [filter, setFilter] = useState<Filter>("all");
  const [byConf, setByConf] = useState(false);
  const table = useAsync(() => api.standings(league?.key ?? ""), [league?.key], { initial });
  const brackets = useAsync(() => api.brackets(league?.key ?? ""), [league?.key]);
  const hasBrackets = !!brackets.data?.length;
  const current: Tab = tab === "brackets" && brackets.data && !hasBrackets ? "standings" : tab;
  useEffect(() => {
    if (league) document.title = `${league.short} ${TAB_LABEL[current].toLowerCase()} · StatLine`;
  }, [league, current]);
  if (!league) return <ErrorState error="Unknown league" />;
  const confs = table.data?.conferences;
  const tabs: Tab[] = hasBrackets ? ["standings", "schedule", "brackets"] : ["standings", "schedule"];
  return (
    <article className="league-page">
      <button className="link back-link" onClick={() => (window.history.length > 1 ? router.back() : router.push("/games"))}>
        ← Back
      </button>
      <h1>{league.short}</h1>
      <div className="seg" role="tablist" aria-label="View">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={current === t} className={current === t ? "active" : ""} onClick={() => router.replace(leagueHref(league.key, t))}>
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>
      {confs?.length ? (
        <div className="lg-filters" role="toolbar" aria-label="Filter">
          <button className={`chip ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>
            All
          </button>
          {table.data?.poll && (
            <button className={`chip ${filter === "top25" ? "active" : ""}`} onClick={() => setFilter("top25")}>
              Top 25
            </button>
          )}
          {confs.map((cf) => (
            <button key={cf.id} className={`chip ${filter === cf.id ? "active" : ""}`} title={cf.name} onClick={() => setFilter(cf.id)}>
              {cf.short}
            </button>
          ))}
        </div>
      ) : null}
      {current === "standings" && table.data?.divisions?.length ? (
        <div className="lg-filters" role="toolbar" aria-label="Group by">
          <button className={`chip ${!byConf ? "active" : ""}`} onClick={() => setByConf(false)}>
            Division
          </button>
          <button className={`chip ${byConf ? "active" : ""}`} onClick={() => setByConf(true)}>
            Conference
          </button>
        </div>
      ) : null}
      {current === "standings" ? (
        table.error ? (
          <ErrorState error={table.error} onRetry={table.reload} />
        ) : !table.data ? (
          <Spinner label="Loading standings" />
        ) : filter === "top25" && table.data.poll ? (
          <PollTable poll={table.data.poll} league={league.key} />
        ) : (
          <StandingsTables
            d={
              table.data.divisions?.length && !byConf
                ? { ...table.data, groups: table.data.divisions }
                : filter === "all"
                  ? table.data
                  : { ...table.data, groups: table.data.groups.filter((g) => g.conferenceId === filter) }
            }
          />
        )
      ) : current === "schedule" ? (
        <ScheduleTab league={league.key} sport={league.sport} filter={filter} />
      ) : (
        <BracketsTab list={filterBrackets(brackets.data ?? [], filter)} league={league.key} />
      )}
    </article>
  );
}

// ---------------------------------------------------------------- standings

function PollTable({ poll, league }: { poll: NonNullable<Standings["poll"]>; league: string }) {
  return (
    <section className="card">
      <h3 className="st-group">{poll.name}</h3>
      <ol className="poll-list">
        {poll.rows.map((r) => {
          const move = r.previous ? r.previous - r.rank : 0;
          return (
            <li key={r.team.id}>
              <Link href={teamHref(league, r.team.id ?? "")} className="poll-row">
                <b className="poll-rank">{r.rank}</b>
                <TeamLogo src={r.team.logo} alt="" size={22} />
                <strong className="poll-name">{r.team.name}</strong>
                <small className="dim">{r.record}</small>
                <small className={`poll-move ${move > 0 ? "win" : move < 0 ? "loss" : "dim"}`}>{move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : "–"}</small>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function BracketsTab({ list, league }: { list: Bracket[]; league: string }) {
  if (!list.length)
    return (
      <p className="muted" style={{ textAlign: "center" }}>
        Nothing for this filter.
      </p>
    );
  return (
    <>
      {list.map((b) => (
        <BracketCard key={b.name} b={b} league={league} />
      ))}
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
  const one = b.groups.length === 1 && b.groups[0].rounds.length === 1 ? b.groups[0].rounds[0] : null;
  if (one)
    return (
      <section className="card">
        <h2 className="fold-title">{b.name}</h2>
        <div className="matchup-grid">
          {one.matchups.map((m) => (
            <Matchup key={m.id} m={m} league={league} />
          ))}
        </div>
      </section>
    );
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
      {m.label && <small className="muted matchup-label">{m.label}</small>}
      {m.teams.map((t) => (
        <span key={t.id ?? t.abbreviation} className={`matchup-team ${m.winnerId === t.id ? "won" : m.winnerId ? "lost" : ""}`}>
          <TeamLogo src={t.logo} alt="" size={18} />
          <span>
            {t.rank && t.rank <= 25 ? <small className="dim">{t.rank} </small> : null}
            {t.abbreviation ?? t.shortName ?? "TBD"}
          </span>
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

function ScheduleTab({ league, sport, filter }: { league: string; sport: string; filter: Filter }) {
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
    const all = groupByDay((games.data ?? []).filter((g) => gameMatches(filter, g)));
    if (!isNow || earlier) return { days: all, hidden: 0 };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const from = all.findIndex((d) => new Date(d.items[0].date).getTime() >= today.getTime());
    return from <= 0 ? { days: all, hidden: 0 } : { days: all.slice(from), hidden: from };
  }, [games.data, isNow, earlier, filter]);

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
      ) : !days.length && !hidden ? (
        <p className="muted" style={{ textAlign: "center" }}>
          {filter === "all" ? "No games this month." : "No games this month for this filter."}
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
        <strong>
          {t.rank && t.rank <= 25 ? <small className="dim">{t.rank} </small> : null}
          {t.name ?? t.abbreviation}
        </strong>
        {/* Final games: the record that game left them with. */}
        {t.record && <small className="dim">{t.record}</small>}
        <span className="lg-fill" />
        {g.state !== "pre" && <b>{t.score}</b>}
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
