"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { buildRadar, describeGame, leagueLabel, teamColor, type GameLog, type PlayerDetail, type StatHighlight, experienceLabel, rookieSeason } from "@player-radar/shared";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { FieldSituation, ScoringPlays } from "@/components/GameFlow";
import { CareerStats } from "@/components/CareerStats";
import { PlayerGames } from "@/components/PlayerGames";
import { PlayerInsight } from "@/components/PlayerInsight";
import { AdSlot } from "@/components/AdSlot";
import { InjuryBanner } from "@/components/InjuryBanner";
import { LeaderboardDialog } from "@/components/Leaderboard";
import { RadarChart } from "@/components/RadarChart";
import { StatTable } from "@/components/StatTable";
import { ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { useAsync } from "@player-radar/shared/react";

export function PlayerView({ initial, initialLog }: { initial?: PlayerDetail; initialLog?: GameLog }) {
  const { sport, league, id } = useParams<{ sport: string; league: string; id: string }>();
  const ref = { sport, league, id };
  const player = useAsync(() => api.player(ref), [sport, league, id], { initial });
  const log = useAsync(() => api.gamelog(ref).catch(() => null), [sport, league, id], { initial: initialLog });
  // The stat tile whose leaderboard is open, for this player only (opening a row lands on another).
  const [board, setBoard] = useState<{ key: string; stat: StatHighlight } | null>(null);
  const pageKey = `${sport}/${league}/${id}`;

  useEffect(() => {
    if (player.data) document.title = `${player.data.name} · StatLine`;
  }, [player.data]);

  if (player.error) return <ErrorState error={player.error} onRetry={player.reload} />;
  if (player.loading || !player.data) return <Spinner label="Loading player" shape="player" />;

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
    ["Rookie season", rookieSeason(p)],
    ["College", p.college],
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
          <h1>
            {p.name}
            {experienceLabel(p.experience) && <span className="muted small player-exp"> ({experienceLabel(p.experience)})</span>}
          </h1>
          <p className="muted">{[p.position, p.jersey && `#${p.jersey}`].filter(Boolean).join(" · ")}</p>
          <div className="hero-actions">
            <FollowButton player={p} />
          </div>
        </div>
      </header>

      {p.injury && <InjuryBanner injury={p.injury} />}

      {p.highlights.length > 0 && (
        <section className="card">
          <h2 className="section-title">{p.highlightsTitle ?? "Season"}</h2>
          <div className="highlights big">
            {p.highlights.map((h) => {
              const body = (
                <>
                  <span className="hl-value">{h.value}</span>
                  <span className="hl-label">{h.label}</span>
                  {h.rank && <span className="hl-rank">{h.rank}</span>}
                </>
              );
              return h.leaders ? (
                <button
                  key={h.name}
                  type="button"
                  className="highlight clickable"
                  title={`${h.displayName}: see the league's top 25`}
                  aria-haspopup="dialog"
                  onClick={() => setBoard({ key: pageKey, stat: h })}
                >
                  {body}
                </button>
              ) : (
                <div key={h.name} className="highlight" title={h.displayName}>
                  {body}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Sponsored slot above the StatLine insight, as in the app. */}
      <AdSlot />
      <PlayerInsight player={p} />

      {board?.key === pageKey && <LeaderboardDialog player={p} stat={board.stat} onClose={() => setBoard(null)} />}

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
            <a className="game-card" href={`/game/${p.sport}/${p.league}/${p.game.id}`}>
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

      <PlayerGameFlow player={p} lastEventId={log.data?.games[0]?.eventId} />

      <PlayerGames player={p} log={log.data ?? null} logLoading={log.loading} />

      {p.stats && (
        <section className="card">
          <h2 className="section-title">Splits</h2>
          <StatTable table={p.stats} />
        </section>
      )}

      <CareerStats player={p} />
    </article>
  );
}

/** The live game's field and scores, or the last game's scores, with the player's own picked out. */
function PlayerGameFlow({ player, lastEventId }: { player: PlayerDetail; lastEventId?: string }) {
  const current = player.game && player.game.state !== "pre" ? player.game.id : undefined;
  const eventId = current ?? lastEventId;
  const game = useAsync(
    () =>
      eventId
        ? api.boxScore({ sport: player.sport, league: player.league, eventId }).catch(() => null)
        : Promise.resolve(null),
    [player.sport, player.league, eventId],
    { keepPrevious: true },
  );
  const g = game.data;
  const { reload } = game;
  const live = g?.state === "in";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(reload, 20_000);
    return () => clearInterval(t);
  }, [live, reload]);
  if (!g || g.state === "pre") return null;
  const opp = g.teams.find((t) => t.team.id !== player.team?.id);
  const title = live ? "Scoring plays · live" : `Last game${opp ? ` vs ${opp.team.abbreviation}` : ""} · scoring plays`;
  return (
    <>
      <FieldSituation g={g} />
      <ScoringPlays g={g} player={player} title={title} fold={false} />
    </>
  );
}
