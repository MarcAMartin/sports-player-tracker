"use client";

import { useState } from "react";
import { matchupColors, type BoxScore, type CourtShot } from "@player-radar/shared";

// Court in feet: 94 long, 50 wide. Away team's shots at the left basket, home team's at the right.
const L = 94;
const W = 50;
const RIM = 5.25; // rim centre, feet from the baseline
/** ESPN's y has the rim at about 1 ft; shift it so shots sit around our rim. */
const ESPN_RIM = 1;
const LINE = "rgba(255,255,255,0.85)";

function spot(shot: CourtShot, home: boolean): { x: number; y: number } {
  const depth = Math.min(L / 2, shot.y - ESPN_RIM + RIM);
  const across = Math.min(W - 1.2, Math.max(1.2, shot.x)); // keep edge shots inside the lines
  return home ? { x: L - depth, y: W - across } : { x: depth, y: across };
}

/** One end of the court: lane, free-throw circle, three-point line, backboard and rim. */
function End({ flip, paint }: { flip?: boolean; paint: string }) {
  const arcR = 23.75;
  const cornerX = RIM + Math.sqrt(arcR * arcR - (W / 2 - 3) * (W / 2 - 3));
  return (
    <g transform={flip ? `translate(${L} ${W}) rotate(180)` : undefined}>
      <rect x={0} y={17} width={19} height={16} fill={paint} opacity={0.55} />
      <rect x={0} y={17} width={19} height={16} fill="none" stroke={LINE} strokeWidth={0.35} />
      <circle cx={19} cy={25} r={6} fill="none" stroke={LINE} strokeWidth={0.35} />
      <path d={`M0 3 H${cornerX} A${arcR} ${arcR} 0 0 1 ${cornerX} ${W - 3} H0`} fill="none" stroke={LINE} strokeWidth={0.35} />
      <line x1={4} y1={22} x2={4} y2={28} stroke={LINE} strokeWidth={0.6} />
      <circle cx={RIM} cy={25} r={0.75} fill="none" stroke="var(--accent2)" strokeWidth={0.4} />
    </g>
  );
}

function Shot({ shot, color, home, last }: { shot: CourtShot; color: string; home: boolean; last: boolean }) {
  const p = spot(shot, home);
  return (
    <g>
      {last && <circle cx={p.x} cy={p.y} r={2.4} fill="none" stroke="#fff" strokeWidth={0.45} />}
      {shot.made ? (
        <circle cx={p.x} cy={p.y} r={1.05} fill={color} stroke="#0A1222" strokeWidth={0.3} />
      ) : (
        <g opacity={0.85}>
          <line x1={p.x - 0.8} y1={p.y - 0.8} x2={p.x + 0.8} y2={p.y + 0.8} stroke={color} strokeWidth={0.45} />
          <line x1={p.x - 0.8} y1={p.y + 0.8} x2={p.x + 0.8} y2={p.y - 0.8} stroke={color} strokeWidth={0.45} />
        </g>
      )}
    </g>
  );
}

function line(shots: CourtShot[]): string {
  const made = shots.filter((x) => x.made).length;
  const threes = shots.filter((x) => x.value === 3);
  const pct = shots.length ? Math.round((made / shots.length) * 100) : 0;
  return `FG ${made}/${shots.length} (${pct}%) · 3PT ${threes.filter((x) => x.made).length}/${threes.length}`;
}

/** Basketball shot chart: every shot from the floor on a full court, this quarter or the whole game. */
export function CourtChart({ g }: { g: BoxScore }) {
  const shots = g.shots ?? [];
  const [range, setRange] = useState<"period" | "game" | null>(null);
  const [away, home] = g.teams;
  if (!shots.length || !away || !home) return null;
  const colors = matchupColors(away.team, home.team);
  const live = g.state === "in";
  const latest = shots.at(-1)!;
  const period = latest.period;
  const mode = range ?? (live ? "period" : "game");
  const shown = mode === "period" ? shots.filter((x) => x.period === period) : shots;
  const lastText = live ? g.plays?.find((p) => p.id === latest.id)?.text : undefined;
  const periodLabel = period > 4 ? (period === 5 ? "OT" : `${period - 4}OT`) : `Q${period}`;
  const label = `Shot chart: ${away.team.abbreviation} ${line(shown.filter((x) => x.teamId === away.team.id))}; ${home.team.abbreviation} ${line(shown.filter((x) => x.teamId === home.team.id))}`;
  return (
    <section className="card court-card">
      <div className="court-head">
        <h2 className="section-title">
          {live && <span className="live-dot" />} {live ? "On the court" : "Shot chart"}
        </h2>
        <div className="seg" role="tablist" aria-label="Shots shown">
          {(
            [
              ["period", periodLabel],
              ["game", "Game"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? "active" : ""} onClick={() => setRange(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <svg className="court" viewBox={`0 0 ${L} ${W}`} role="img" aria-label={label}>
        <rect x={0} y={0} width={L} height={W} fill="#B98455" />
        <rect x={0} y={0} width={L} height={W} fill="none" stroke={LINE} strokeWidth={0.7} />
        <line x1={L / 2} y1={0} x2={L / 2} y2={W} stroke={LINE} strokeWidth={0.35} />
        <circle cx={L / 2} cy={W / 2} r={6} fill="none" stroke={LINE} strokeWidth={0.35} />
        <End paint={colors.away} />
        <End flip paint={colors.home} />
        {shown.map((x) => {
          const isHome = x.teamId === home.team.id;
          return <Shot key={x.id} shot={x} home={isHome} color={isHome ? colors.home : colors.away} last={live && x.id === latest.id} />;
        })}
      </svg>
      <div className="court-lines">
        {[away, home].map((t) => (
          <div key={t.team.id} className="court-line">
            <i style={{ background: t === home ? colors.home : colors.away }} />
            <b>{t.team.abbreviation}</b>
            <span className="muted">{line(shown.filter((x) => x.teamId === t.team.id))}</span>
          </div>
        ))}
      </div>
      <p className="dim small">● made · ✕ missed{live ? " · ring = latest shot" : ""}</p>
      {lastText && (
        <div>
          <span className="section-title small">Last shot</span>
          <p className="muted small">{lastText}</p>
        </div>
      )}
    </section>
  );
}
