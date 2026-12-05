"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { LEAGUES, findLeague } from "@player-radar/shared";
import { TeamLogo } from "@/components/Avatar";
import { PlayerRow } from "@/components/PlayerRow";
import { ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { useAsync } from "@player-radar/shared/react";

/** League → team → roster drill-down. State lives in the URL (?league=nba&team=13). */
export function BrowseView() {
  const router = useRouter();
  const params = useSearchParams();
  const league = findLeague(params.get("league") ?? "nba") ?? LEAGUES[0];
  const teamId = params.get("team");

  const teams = useAsync(() => api.teams(league.key), [league.key]);
  const roster = useAsync(() => (teamId ? api.roster(league.key, teamId) : Promise.resolve(null)), [league.key, teamId]);

  const go = (l: string, t?: string) => router.replace(`/browse?league=${l}${t ? `&team=${t}` : ""}`);

  return (
    <>
      <section className="page-head">
        <h1>Browse {league.short}</h1>
      </section>
      <div className="chip-row">
        {LEAGUES.map((l) => (
          <button key={l.key} className={`chip ${league.key === l.key ? "active" : ""}`} onClick={() => go(l.key)}>
            {l.short}
          </button>
        ))}
      </div>

      {teamId ? (
        <>
          <button className="btn ghost" onClick={() => go(league.key)}>
            ← All {league.short} teams
          </button>
          {roster.error ? (
            <ErrorState error={roster.error} onRetry={roster.reload} />
          ) : roster.loading || !roster.data ? (
            <Spinner label="Loading roster" />
          ) : (
            <>
              <h2 className="team-title">
                <TeamLogo src={roster.data.team.logo} alt="" size={36} /> {roster.data.team.name}
              </h2>
              {roster.data.groups.map((g) => (
                <section key={g.name}>
                  {roster.data!.groups.length > 1 && <h3 className="section-title">{g.name}</h3>}
                  <div className="list">
                    {g.players.map((p) => (
                      <PlayerRow key={p.id} player={p} />
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
        </>
      ) : teams.error ? (
        <ErrorState error={teams.error} onRetry={teams.reload} />
      ) : teams.loading ? (
        <Spinner label="Loading teams" />
      ) : (
        <div className="team-grid">
          {teams.data?.map((t) => (
            <button key={t.id} className="team-tile" onClick={() => go(league.key, t.id)}>
              <TeamLogo src={t.logo} alt="" size={44} />
              <span>{t.name}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
