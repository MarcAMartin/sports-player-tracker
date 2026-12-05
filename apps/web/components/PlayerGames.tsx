"use client";

import Link from "next/link";
import { useState } from "react";
import { formatGameDate, type GameLog, type PlayerSummary } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { api } from "@/lib/api";
import { gameHref } from "@/lib/links";
import { TeamLogo } from "./Avatar";
import { GameLogChart } from "./GameLogChart";

const signed = (n?: number) => (n == null ? "" : n > 0 ? `+${n}` : String(n));

/** Player page: "Last 10 games" (chart + game log) and "Next games" (schedule with lines) tabs. */
export function PlayerGames({ player, log, logLoading }: { player: PlayerSummary; log: GameLog | null; logLoading: boolean }) {
  const hasLog = !!log && log.games.length > 0;
  const [picked, setPicked] = useState<"last" | "next" | null>(null);
  // Default to the game log, or the schedule for players with no games yet (rookies, injured all year).
  const tab = picked ?? (hasLog || logLoading ? "last" : "next");

  return (
    <section className="card">
      <div className="pt-tabs player-tabs" role="tablist" aria-label="Games">
        <button role="tab" aria-selected={tab === "last"} className={tab === "last" ? "active" : ""} onClick={() => setPicked("last")}>
          {hasLog ? `Last ${Math.min(10, log!.games.length)} games` : "Last games"}
        </button>
        <button role="tab" aria-selected={tab === "next"} className={tab === "next" ? "active" : ""} onClick={() => setPicked("next")}>
          Next games
        </button>
        {tab === "last" && log?.season && <span className="muted small player-tabs-note">{log.season}</span>}
      </div>
      <div role="tabpanel">{tab === "last" ? <LastGames log={log} loading={logLoading} /> : <NextGames player={player} />}</div>
    </section>
  );
}

function LastGames({ log, loading }: { log: GameLog | null; loading: boolean }) {
  if (!log || !log.games.length) return <p className="muted">{loading ? "Loading games…" : "No games played this season yet."}</p>;
  return (
    <>
      <GameLogChart log={log} />
      <div className="table-wrap">
        <table className="stat-table">
          <thead>
            <tr>
              <th>Date</th>
              <th className="opp">Opp</th>
              <th>Result</th>
              {log.labels.map((l, i) => (
                <th key={i} title={log.displayNames[i]}>
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {log.games.slice(0, 15).map((g) => (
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
    </>
  );
}

function NextGames({ player }: { player: PlayerSummary }) {
  const next = useAsync(() => api.upcoming(player), [player.sport, player.league, player.id]);
  if (next.error) return <p className="muted">Couldn&apos;t load the schedule: {next.error.message}</p>;
  if (!next.data) return <p className="muted">Loading schedule…</p>;
  if (!next.data.length) return <p className="muted">No upcoming games scheduled.</p>;
  const provider = next.data.find((g) => g.odds?.provider)?.odds?.provider;

  return (
    <>
      <div className="table-wrap">
        <table className="stat-table next-games">
          <thead>
            <tr>
              <th>Date</th>
              <th className="opp">Opp</th>
              <th>Time</th>
              <th className="left">TV</th>
              <th>Spread</th>
              <th>O/U</th>
              <th>Moneyline</th>
            </tr>
          </thead>
          <tbody>
            {next.data.map((g) => {
              const mine = g.competitors.find((c) => c.id === g.teamId);
              const opp = g.competitors.find((c) => c.id !== g.teamId);
              const away = g.competitors.find((c) => c.homeAway === "away");
              const home = g.competitors.find((c) => c.homeAway === "home");
              const d = new Date(g.date);
              const o = g.odds;
              const href = gameHref({ sport: player.sport, league: player.league, eventId: g.eventId }, player.id);
              return (
                <tr key={g.eventId}>
                  <td>
                    <Link href={href} className="next-link">
                      {d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}
                    </Link>
                  </td>
                  <td className="opp">
                    {mine?.homeAway === "away" ? "@" : "vs"} <TeamLogo src={opp?.logo} alt="" size={16} /> {opp?.abbreviation}
                  </td>
                  <td>{g.timeValid ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "TBD"}</td>
                  <td className="left muted">{g.broadcast ?? "—"}</td>
                  <td>{o?.spreadText ?? <span className="muted">—</span>}</td>
                  <td>{o?.overUnder ?? <span className="muted">—</span>}</td>
                  <td>
                    {o?.awayMoneyline != null || o?.homeMoneyline != null ? (
                      `${away?.abbreviation} ${signed(o?.awayMoneyline)} / ${home?.abbreviation} ${signed(o?.homeMoneyline)}`
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small next-foot">
        {provider ? `Lines: ${provider}. ` : ""}Books post lines a few days ahead; later games show “—” until then. Tap a date for the game page.
      </p>
    </>
  );
}
