"use client";

import { useMemo, useState } from "react";
import { formatGameDate, parseStat, primaryStatIndex, type GameLog } from "@player-radar/shared";
import { TeamLogo } from "./Avatar";

/** Bar chart of one stat over the last N games, with a picker for which stat to show. */
export function GameLogChart({ log, games = 10 }: { log: GameLog; games?: number }) {
  const numericCols = useMemo(
    () =>
      log.labels
        .map((label, i) => ({ label, i, name: log.displayNames[i] ?? label }))
        .filter(({ i }) => log.games.some((g) => Number.isFinite(parseStat(g.values[i])) && !g.values[i]?.includes("-"))),
    [log],
  );
  const [col, setCol] = useState(() => primaryStatIndex(log));
  const recent = log.games.slice(0, games).reverse();
  const values = recent.map((g) => parseStat(g.values[col]));
  const max = Math.max(1, ...values.filter(Number.isFinite));
  const finite = values.filter(Number.isFinite);
  const avg = finite.length ? finite.reduce((a, b) => a + b, 0) / finite.length : 0;

  if (recent.length === 0) return null;

  return (
    <div className="gamelog-chart">
      <div className="chip-row" role="tablist">
        {numericCols.map(({ label, i, name }) => (
          <button key={i} role="tab" aria-selected={i === col} title={name} className={`chip ${i === col ? "active" : ""}`} onClick={() => setCol(i)}>
            {label}
          </button>
        ))}
      </div>
      <div className="bars" style={{ ["--avg" as string]: `${(avg / max) * 100}%` }}>
        <div className="avg-line">
          <span>avg {avg.toFixed(1)}</span>
        </div>
        {recent.map((g, idx) => {
          const v = values[idx];
          return (
            <div key={g.eventId} className="bar-col" title={`${formatGameDate(g.date)} ${g.atVs ?? ""} ${g.opponent?.abbreviation ?? ""} · ${g.values[col]}`}>
              <span className="bar-value">{g.values[col]}</span>
              <div className={`bar ${g.result === "W" ? "win" : g.result === "L" ? "loss" : ""}`} style={{ height: `${Number.isFinite(v) ? (v / max) * 100 : 0}%` }} />
              <TeamLogo src={g.opponent?.logo} alt={g.opponent?.abbreviation ?? ""} size={18} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
