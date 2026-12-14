"use client";

import Link from "next/link";
import { AdSlot } from "@/components/AdSlot";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { findLeague, formatGameDate, teamColor, type TeamSchedule, type TeamScheduleGame } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { Fold } from "@/components/GameFlow";
import { ErrorState, Spinner } from "@/components/States";
import { TeamBell } from "@/components/TeamBell";
import { TrendingList } from "@/components/TrendingList";
import { api } from "@/lib/api";
import { gameHref, playerHref } from "@/lib/links";

/** One team: record and form, the week's trending players, the season schedule with results, the roster. */
export function TeamView({ initial }: { initial?: TeamSchedule }) {
  const { league, id } = useParams<{ league: string; id: string }>();
  const router = useRouter();
  const sched = useAsync(() => api.teamSchedule(league, id), [league, id], { keepPrevious: true, initial });
  useEffect(() => {
    if (sched.data) document.title = `${sched.data.team.name} · StatLine`;
  }, [sched.data]);

  if (sched.error && !sched.data) return <ErrorState error={sched.error} onRetry={sched.reload} />;
  if (!sched.data) return <Spinner label="Loading team" shape="player" />;
  const d = sched.data;
  return (
    <article className="team-page">
      <button className="link back-link" onClick={() => (window.history.length > 1 ? router.back() : router.push("/games"))}>
        ← Back
      </button>
      <TeamHeader league={league} d={d} />
      {/* Sponsored slot under the team header, as in the app. */}
      <AdSlot />
      <div className="team-stack">
        <TeamTrending league={league} d={d} />
        <Schedule league={league} d={d} />
      </div>
      <TeamRoster league={league} d={d} />
    </article>
  );
}

function wl(games: TeamScheduleGame[]): string {
  const w = games.filter((g) => g.result === "W").length;
  const l = games.filter((g) => g.result === "L").length;
  const t = games.filter((g) => g.result === "T").length;
  return t ? `${w}-${l}-${t}` : `${w}-${l}`;
}

function TeamHeader({ league, d }: { league: string; d: TeamSchedule }) {
  const played = d.games.filter((g) => g.result);
  const last = played.slice(-10);
  let streak = "";
  for (let i = played.length - 1, n = 0; i >= 0; i--) {
    if (played[i].result !== played[played.length - 1].result) break;
    streak = `${played[i].result}${++n}`;
  }
  const facts = [
    { label: "Home", value: wl(played.filter((g) => g.home)) },
    { label: "Away", value: wl(played.filter((g) => !g.home)) },
    { label: "Last 10", value: wl(last) },
    ...(streak ? [{ label: "Streak", value: streak }] : []),
  ];
  return (
    <section className="card team-head" style={{ borderTopColor: teamColor(d.team.color) }}>
      <div className="team-head-top">
        <TeamLogo src={d.team.logo} alt="" size={72} />
        <div>
          <h1>
            {d.team.rank ? <span className="muted">{d.team.rank} </span> : null}
            {d.team.name}
          </h1>
          <p className="muted">{[d.record, d.standing].filter(Boolean).join(" · ")}</p>
          {d.season && <p className="dim small">{d.season} season</p>}
        </div>
        <TeamBell league={league} team={d.team} />
      </div>
      {played.length > 0 && (
        <div className="team-facts">
          {facts.map((f) => (
            <div key={f.label}>
              <b>{f.value}</b>
              <small className="dim">{f.label}</small>
            </div>
          ))}
        </div>
      )}
      {last.length > 0 && (
        <div className="team-form" aria-label="Last 10 results">
          {last.map((g) => (
            <span key={g.eventId} className={`form-pip ${g.result === "W" ? "w" : g.result === "L" ? "l" : ""}`}>
              {g.result}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function TeamTrending({ league, d }: { league: string; d: TeamSchedule }) {
  const board = useAsync(() => api.teamTrending(league, [d.team.id]), [league, d.team.id]);
  if (board.error) return null;
  return (
    <section className="card trending">
      <h2 className="section-title">Trending</h2>
      {board.data ? (
        <TrendingList rows={board.data[0]?.players ?? []} color={d.team.color} empty="No games for this team in the past week." />
      ) : (
        <p className="muted small">Loading…</p>
      )}
      <p className="dim small sq-foot">Ranked by the week&apos;s Trending score (production over the last 7 days), 100 = best in the league.</p>
    </section>
  );
}

function Schedule({ league, d }: { league: string; d: TeamSchedule }) {
  const sport = findLeague(league)?.sport ?? "";
  const [all, setAll] = useState(false);
  // By default: the last 5 results, anything live, and the next 5.
  const shown = useMemo(() => {
    if (all) return d.games;
    const next = d.games.findIndex((g) => g.state !== "post");
    const at = next < 0 ? d.games.length : next;
    return d.games.slice(Math.max(0, at - 5), at + 5);
  }, [all, d.games]);
  if (!d.games.length) return null;
  return (
    <Fold id="team-schedule" title="Schedule" note={`${wl(d.games)} · ${d.games.length} games`} className="team-schedule">
      <ol className="sched-list">
        {shown.map((g) => (
          <li key={g.eventId}>
            <Link href={gameHref({ sport, league, eventId: g.eventId })} className="sched-row">
              <span className="dim small sched-date">{formatGameDate(g.date)}</span>
              <span className="muted small sched-ha">{g.home ? "vs" : "@"}</span>
              <TeamLogo src={g.opponent.logo} alt="" size={22} />
              <strong className="sched-opp">
                {g.opponent.rank ? <small className="dim">{g.opponent.rank} </small> : null}
                {g.opponent.abbreviation ?? g.opponent.name}
              </strong>
              {g.state === "post" ? (
                <span className="sched-result">
                  <b className={g.result === "W" ? "win" : g.result === "L" ? "loss" : "muted"}>
                    {g.result ?? ""} {g.teamScore}-{g.oppScore}
                  </b>
                  {g.record && <small className="dim">{g.record}</small>}
                </span>
              ) : g.state === "in" ? (
                <span className="sched-result">
                  <b className="loss">● {g.teamScore}-{g.oppScore}</b>
                </span>
              ) : (
                <span className="muted small sched-result">
                  {[g.timeValid ? new Date(g.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "TBD", g.broadcast].filter(Boolean).join(" · ")}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
      {(d.games.length > shown.length || all) && (
        <button className="btn ghost small" onClick={() => setAll((v) => !v)}>
          {all ? "Show recent and next" : `Show full season (${d.games.length})`}
        </button>
      )}
    </Fold>
  );
}

function TeamRoster({ league, d }: { league: string; d: TeamSchedule }) {
  const roster = useAsync(() => api.roster(league, d.team.id), [league, d.team.id]);
  return (
    <section className="card preview-rosters">
      <h2 className="section-title">Roster · track anyone</h2>
      {roster.error ? (
        <p className="muted small">Couldn&apos;t load the roster.</p>
      ) : !roster.data ? (
        <p className="muted small">Loading roster…</p>
      ) : (
        roster.data.groups.map((grp) => (
          <div key={grp.name} className="preview-block">
            {roster.data!.groups.length > 1 && <h3 className="section-title">{grp.name}</h3>}
            <div className="preview-roster">
              {grp.players.map((pl) => {
                const player = { ...pl, team: pl.team ?? d.team };
                return (
                  <div key={pl.id} className="preview-player">
                    <Link href={playerHref(player)} className="preview-player-who">
                      <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={34} />
                      <span>
                        <strong>{player.name}</strong>
                        <small className="muted">{[player.position, player.jersey && `#${player.jersey}`].filter(Boolean).join(" · ")}</small>
                      </span>
                    </Link>
                    <FollowButton player={player} compact />
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
