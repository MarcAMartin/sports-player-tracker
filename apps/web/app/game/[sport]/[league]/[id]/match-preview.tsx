"use client";

import Link from "next/link";
import { useState } from "react";
import { matchupColors, teamColor, type BoxScore, type BoxScoreTeam, type PlayerSummary, type PreviewTeam } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { api } from "@/lib/api";
import { playerHref, teamHref } from "@/lib/links";
import { TrendingList } from "@/components/TrendingList";
import { Fold } from "@/components/GameFlow";

/**
 * Full match preview for a game that hasn't started: win chances, the preview story, each
 * team's form, season leaders and injuries, and both rosters. Every player can be tracked here.
 */
export function MatchPreview({ g }: { g: BoxScore }) {
  const p = g.preview;
  const [away, home] = g.teams;
  const sides = g.teams.map((t, i) => ({ t, pv: p?.teams.find((x) => x.teamId === t.team.id) ?? p?.teams[i] }));
  // The away team switches to its alternate color when both teams look alike.
  const colors = away && home ? matchupColors(away.team, home.team) : undefined;
  return (
    <div className="preview">
      {(away && home && sides[0].pv?.winChance != null && sides[1].pv?.winChance != null) || p?.series || p?.broadcast ? (
        <section className="card preview-odds">
          {away && home && sides[0].pv?.winChance != null && sides[1].pv?.winChance != null && (
            <WinChance away={away} home={home} a={sides[0].pv.winChance} h={sides[1].pv!.winChance!} />
          )}
          <div className="preview-facts">
            {p?.broadcast && (
              <span>
                <small>Watch</small> {p.broadcast}
              </span>
            )}
            {p?.series && (
              <span>
                <small>Season series</small> {p.series}
              </span>
            )}
          </div>
        </section>
      ) : null}

      {p?.headline && (
        <section className="card preview-story">
          <h2>{p.headline}</h2>
          {p.description && <p className="muted">{p.description}</p>}
        </section>
      )}

      <div className="preview-teams">
        {sides.map(({ t, pv }) => (
          <TeamPanel key={t.team.id} t={t} pv={pv} league={g.league} color={t === away ? colors?.away : colors?.home} />
        ))}
      </div>

      <PreviewTrending g={g} />
      <Rosters g={g} />
    </div>
  );
}

function WinChance({ away, home, a, h }: { away: BoxScoreTeam; home: BoxScoreTeam; a: number; h: number }) {
  const total = a + h || 100;
  return (
    <div className="win-chance">
      <div className="win-chance-labels">
        <span>
          <b>{Math.round((a / total) * 100)}%</b> {away.team.abbreviation}
        </span>
        <small className="muted">Win chance (ESPN)</small>
        <span>
          {home.team.abbreviation} <b>{Math.round((h / total) * 100)}%</b>
        </span>
      </div>
      <div className="win-chance-bar">
        <i style={{ width: `${(a / total) * 100}%`, background: matchupColors(away.team, home.team).away }} />
        <i style={{ width: `${(h / total) * 100}%`, background: matchupColors(away.team, home.team).home }} />
      </div>
    </div>
  );
}

function TeamPanel({ t, pv, color, league }: { t: BoxScoreTeam; pv?: PreviewTeam; color?: string; league: string }) {
  return (
    <section className="card preview-team" style={{ borderTopColor: color ?? teamColor(t.team.color) }}>
      <header className="preview-team-head">
        <Link href={teamHref(league, t.team.id)} className="preview-team-link">
          <TeamLogo src={t.team.logo} alt="" size={36} />
        </Link>
        <div>
          <Link href={teamHref(league, t.team.id)} className="preview-team-link">
            <strong>{t.team.name || t.team.abbreviation} ›</strong>
          </Link>
          <span className="muted small">
            {[t.record, pv?.splitRecord && `${pv.splitRecord} ${t.homeAway === "home" ? "home" : "away"}`].filter(Boolean).join(" · ")}
          </span>
        </div>
      </header>

      {pv && pv.lastFive.length > 0 && (
        <div className="preview-block">
          <h3 className="section-title">Last {pv.lastFive.length}</h3>
          <div className="form-row">
            {pv.lastFive.map((e, i) => (
              <span key={i} className={`form-pill ${e.result === "W" ? "win" : e.result === "L" ? "loss" : ""}`} title={[e.atVs, e.opponent, e.score].filter(Boolean).join(" ")}>
                <b>{e.result ?? "–"}</b>
                <small>
                  {e.atVs === "@" ? "@" : ""}
                  {e.opponent}
                </small>
              </span>
            ))}
          </div>
        </div>
      )}

      {pv && pv.leaders.length > 0 && (
        <div className="preview-block">
          <h3 className="section-title">Season leaders</h3>
          {pv.leaders.map((l) => (
            <PreviewPlayer key={l.label} player={l.player}>
              <span className="preview-stat">
                <b>{l.value}</b> <small>{l.label}</small>
              </span>
            </PreviewPlayer>
          ))}
        </div>
      )}

      <div className="preview-block">
        <h3 className="section-title">Injuries</h3>
        {pv && pv.injuries.length > 0 ? (
          pv.injuries.map((i) => (
            <PreviewPlayer key={i.player.id} player={i.player}>
              <span className={`row-injury ${/out/i.test(i.status) ? "out" : ""}`}>{i.status}</span>
              {i.detail && <small className="muted preview-detail">{i.detail}</small>}
            </PreviewPlayer>
          ))
        ) : (
          <p className="muted small">None reported.</p>
        )}
      </div>
    </section>
  );
}

function PreviewPlayer({ player, children }: { player: PlayerSummary; children?: React.ReactNode }) {
  return (
    <div className="preview-player">
      <Link href={playerHref(player)} className="preview-player-who">
        <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={34} />
        <span>
          <strong>{player.name}</strong>
          <small className="muted">{[player.position, player.jersey && `#${player.jersey}`].filter(Boolean).join(" · ")}</small>
        </span>
      </Link>
      <span className="preview-player-info">{children}</span>
      <FollowButton player={player} compact />
    </div>
  );
}

/** Before the game: each squad ranked by the past week's trend score. */
function PreviewTrending({ g }: { g: BoxScore }) {
  const ids = g.teams.map((t) => t.team.id);
  const board = useAsync(() => api.teamTrending(g.league, ids), [g.league, ids.join(",")]);
  const [tab, setTab] = useState(0);
  const team = g.teams[tab] ?? g.teams[0];
  if (!team || board.error) return null;
  const rows = board.data?.find((x) => x.teamId === team.team.id)?.players ?? [];
  return (
    <Fold id="trending" title="Trending" note="This week" className="trending">
      <div className="seg" role="tablist" aria-label="Team">
        {g.teams.map((t, i) => (
          <button key={t.team.id} role="tab" aria-selected={tab === i} className={tab === i ? "active" : ""} onClick={() => setTab(i)}>
            <TeamLogo src={t.team.logo} alt="" size={20} /> {t.team.abbreviation}
          </button>
        ))}
      </div>
      {board.data ? (
        <TrendingList key={tab} rows={rows} color={team.team.color} empty="No games for this team in the past week." />
      ) : (
        <p className="muted small">Loading…</p>
      )}
      <p className="dim small sq-foot">Ranked by the week&apos;s Trending score (production over the last 7 days), 100 = best in the league.</p>
    </Fold>
  );
}

/** Both teams' full rosters, one team at a time, each player trackable. */
function Rosters({ g }: { g: BoxScore }) {
  const [tab, setTab] = useState(0);
  const team = g.teams[tab];
  const roster = useAsync(() => (team ? api.roster(g.league, team.team.id) : Promise.resolve(null)), [g.league, team?.team.id]);
  if (!team) return null;
  return (
    <section className="card preview-rosters">
      <h2 className="section-title">Rosters · track anyone</h2>
      <div className="seg" role="tablist" aria-label="Team roster">
        {g.teams.map((t, i) => (
          <button key={t.team.id} role="tab" aria-selected={tab === i} className={tab === i ? "active" : ""} onClick={() => setTab(i)}>
            <TeamLogo src={t.team.logo} alt="" size={20} /> {t.team.abbreviation}
          </button>
        ))}
      </div>
      {roster.error ? (
        <p className="muted small">Couldn&apos;t load the roster.</p>
      ) : !roster.data ? (
        <p className="muted small">Loading roster…</p>
      ) : (
        roster.data.groups.map((grp) => (
          <div key={grp.name} className="preview-block">
            {roster.data!.groups.length > 1 && <h3 className="section-title">{grp.name}</h3>}
            <div className="preview-roster">
              {grp.players.map((pl) => (
                <PreviewPlayer key={pl.id} player={{ ...pl, team: pl.team ?? team.team }} />
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
