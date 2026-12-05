"use client";

import { useParams } from "next/navigation";
import { useEffect } from "react";
import { buildRadar, describeGame, formatGameDate, leagueLabel, teamColor } from "@player-radar/shared";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { GameLogChart } from "@/components/GameLogChart";
import { NewsList } from "@/components/NewsList";
import { RadarChart } from "@/components/RadarChart";
import { StatTable } from "@/components/StatTable";
import { ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { useAsync } from "@player-radar/shared/react";

export function PlayerView() {
  const { sport, league, id } = useParams<{ sport: string; league: string; id: string }>();
  const ref = { sport, league, id };
  const player = useAsync(() => api.player(ref), [sport, league, id]);
  const log = useAsync(() => api.gamelog(ref).catch(() => null), [sport, league, id]);

  useEffect(() => {
    if (player.data) document.title = `${player.data.name} · Player Radar`;
  }, [player.data]);

  if (player.error) return <ErrorState error={player.error} onRetry={player.reload} />;
  if (player.loading || !player.data) return <Spinner label="Loading player" />;

  const p = player.data;
  const color = teamColor(p.team?.color);
  const hasRadar = buildRadar(p.stats) != null;
  const bio = [
    ["Age", p.age],
    ["Height", p.height],
    ["Weight", p.weight],
    ["Born", p.birthPlace],
    ["Experience", p.experience],
    ["Draft", p.draft],
    ["Status", p.status],
  ].filter(([, v]) => v != null && v !== "") as [string, string | number][];

  return (
    <article className="player" style={{ ["--team" as string]: color }}>
      <header className="player-hero">
        <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={128} />
        <div className="player-hero-text">
          <span className="eyebrow">
            <TeamLogo src={p.team?.logo} alt="" size={18} /> {p.team?.name} · {leagueLabel(p.league)}
          </span>
          <h1>{p.name}</h1>
          <p className="muted">{[p.position, p.jersey && `#${p.jersey}`].filter(Boolean).join(" · ")}</p>
          <div className="hero-actions">
            <FollowButton player={p} />
            {p.espnUrl && (
              <a className="btn ghost" href={p.espnUrl} target="_blank" rel="noreferrer">
                ESPN profile ↗
              </a>
            )}
          </div>
        </div>
      </header>

      {p.highlights.length > 0 && (
        <section className="card">
          <h2 className="section-title">{p.highlightsTitle ?? "Season"}</h2>
          <div className="highlights big">
            {p.highlights.map((h) => (
              <div key={h.name} className="highlight" title={h.displayName}>
                <span className="hl-value">{h.value}</span>
                <span className="hl-label">{h.label}</span>
                {h.rank && <span className="hl-rank">{h.rank}</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className={`player-grid ${hasRadar ? "" : "single"}`}>
        {hasRadar && (
          <section className="card">
            <h2 className="section-title">Radar · season vs career</h2>
            <RadarChart stats={p.stats} />
          </section>
        )}

        <section className="card">
          <h2 className="section-title">{p.gameLabel ?? "Game"}</h2>
          {p.game ? (
            <a className="game-card" href={p.game.url} target="_blank" rel="noreferrer">
              <div className="game-teams">
                {p.game.competitors.map((c) => (
                  <div key={c.abbreviation ?? c.name} className={`game-team ${c.winner ? "winner" : ""}`}>
                    <TeamLogo src={c.logo} alt="" size={40} />
                    <span>{c.abbreviation}</span>
                    {p.game?.state !== "pre" && <b>{c.score}</b>}
                  </div>
                ))}
              </div>
              <p className="muted small">{describeGame(p.game)}</p>
            </a>
          ) : (
            <p className="muted">No game scheduled.</p>
          )}
          {bio.length > 0 && (
            <dl className="bio">
              {bio.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>

      {log.data && log.data.games.length > 0 && (
        <section className="card">
          <h2 className="section-title">Last {Math.min(10, log.data.games.length)} games · {log.data.season}</h2>
          <GameLogChart log={log.data} />
          <div className="table-wrap">
            <table className="stat-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Opp</th>
                  <th>Result</th>
                  {log.data.labels.map((l, i) => (
                    <th key={i} title={log.data!.displayNames[i]}>
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {log.data.games.slice(0, 15).map((g) => (
                  <tr key={g.eventId}>
                    <td>{formatGameDate(g.date)}</td>
                    <td className="opp">
                      {g.atVs} <TeamLogo src={g.opponent?.logo} alt="" size={16} /> {g.opponent?.abbreviation}
                    </td>
                    <td className={g.result === "W" ? "win" : g.result === "L" ? "loss" : ""}>
                      {g.result} {g.score}
                    </td>
                    {g.values.map((v, i) => (
                      <td key={i}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {p.stats && (
        <section className="card">
          <h2 className="section-title">Splits</h2>
          <StatTable table={p.stats} />
        </section>
      )}

      {p.news.length > 0 && (
        <section className="card">
          <h2 className="section-title">Latest news</h2>
          <NewsList items={p.news} />
        </section>
      )}
    </article>
  );
}
