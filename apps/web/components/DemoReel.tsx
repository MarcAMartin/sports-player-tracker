"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";

/**
 * A looping, self-drawn product demo for the landing page: track a player, follow a live game,
 * see a season-vs-career radar. Stats are illustrative sample numbers, labelled as such.
 *
 * Timeline: 3 scenes x 5 s, ticking every 100 ms. With "reduce motion" on, scenes swap every
 * 6 s and show their finished state, with no in-scene animation.
 */

const SCENE_TICKS = 50; // 5 s per scene at 100 ms a tick
const SCENES = ["Track", "Live", "Radar"] as const;

const HEAD = "https://a.espncdn.com/i/headshots";
const LOGO = "https://a.espncdn.com/i/teamlogos";
const FLAGG = { name: "Cooper Flagg", short: "C. Flagg", team: "DAL", meta: "Mavericks · F #32", headshot: `${HEAD}/nba/players/full/5041939.png`, color: "0064B1" };
const LEBRON = { name: "LeBron James", short: "L. James", team: "PHI", meta: "76ers · F #23", headshot: `${HEAD}/nba/players/full/1966.png`, color: "006BB6" };
const CLARK = { name: "Caitlin Clark", short: "C. Clark", team: "IND", meta: "Fever · G #22", headshot: `${HEAD}/wnba/players/full/4433403.png`, color: "0C2340" };

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** Interpolates a whole number from a to b as p goes 0 to 1. */
const lerp = (a: number, b: number, p: number) => Math.round(a + (b - a) * clamp(p));

export function DemoReel() {
  const ref = useRef<HTMLDivElement>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = window.setInterval(
      () => {
        // Don't animate a copy that's hidden (the page renders one for desktop, one for phones).
        if (!ref.current?.offsetParent) return;
        setTick((t) => (reduced ? (Math.floor(t / SCENE_TICKS) + 1) * SCENE_TICKS + SCENE_TICKS - 1 : t + 1) % (SCENE_TICKS * SCENES.length));
      },
      reduced ? 6000 : 100,
    );
    return () => window.clearInterval(id);
  }, []);

  const scene = Math.floor(tick / SCENE_TICKS);
  const p = tick % SCENE_TICKS; // 0..49 within the scene

  return (
    <div className="demo" ref={ref} aria-label="Animated preview of StatLine: tracking Cooper Flagg, a live Mavericks vs 76ers game, and Caitlin Clark's season radar" role="img">
      <div className="demo-window">
        <div className="demo-bar">
          <span />
          <span />
          <span />
          <em>mystatline.com</em>
        </div>
        <div className="demo-body">
          {scene === 0 && <TrackScene p={p} />}
          {scene === 1 && <LiveScene p={p} />}
          {scene === 2 && <RadarScene p={p} />}
        </div>
      </div>
      <div className="demo-steps">
        {SCENES.map((s, i) => (
          <span key={s} className={i === scene ? "active" : ""}>
            <i style={i === scene ? { width: `${((p + 1) / SCENE_TICKS) * 100}%` } : i < scene ? { width: "100%" } : undefined} />
            {s}
          </span>
        ))}
      </div>
      <p className="demo-note">Demo with sample stats</p>
    </div>
  );
}

function TrackScene({ p }: { p: number }) {
  const typed = FLAGG.name.slice(0, clamp(Math.floor((p - 3) / 1.4), 0, FLAGG.name.length));
  const showResult = typed.length >= 3;
  const tracked = p >= 27;
  return (
    <div className="demo-scene">
      <div className="demo-title">Tracker</div>
      <div className="demo-search">
        <span className="demo-search-icon">⌕</span>
        <span>{typed || <span className="demo-placeholder">Add a player…</span>}</span>
        {typed && p < 27 && <span className="demo-caret" />}
      </div>
      <div className={`demo-result ${showResult ? "in" : ""}`}>
        <Avatar name={FLAGG.name} src={FLAGG.headshot} color={FLAGG.color} size={40} />
        <div className="demo-grow">
          <strong>{FLAGG.name}</strong>
          <span className="muted">NBA · {FLAGG.meta}</span>
        </div>
        <span className={`demo-track ${tracked ? "on" : ""} ${p >= 24 && p < 27 ? "press" : ""}`}>{tracked ? "✓ Tracking" : "+ Track"}</span>
      </div>
      <div className="demo-label">Your players</div>
      <div className="demo-roster">
        {[LEBRON, CLARK].map((pl) => (
          <RosterChip key={pl.name} pl={pl} />
        ))}
        {tracked && <RosterChip pl={FLAGG} fresh />}
      </div>
    </div>
  );
}

function RosterChip({ pl, fresh }: { pl: typeof FLAGG; fresh?: boolean }) {
  return (
    <div className={`demo-chip ${fresh ? "fresh" : ""}`}>
      <Avatar name={pl.name} src={pl.headshot} color={pl.color} size={28} />
      <span>{pl.short}</span>
    </div>
  );
}

function LiveScene({ p }: { p: number }) {
  const k = p / 45;
  const clockSecs = lerp(5 * 60 + 48, 60 + 12, k);
  const clock = `${Math.floor(clockSecs / 60)}:${String(clockSecs % 60).padStart(2, "0")}`;
  return (
    <div className="demo-scene">
      <div className="demo-title">
        Games <span className="demo-live"><i className="live-dot" /> Live now</span>
      </div>
      <div className="demo-game">
        <div className="demo-score">
          <Team abbr="DAL" league="nba" score={lerp(74, 83, k)} />
          <div className="demo-clock">
            <span className="live-badge">LIVE</span>
            <span>Q3 · {clock}</span>
          </div>
          <Team abbr="PHI" league="nba" score={lerp(77, 84, k)} right />
        </div>
        <StatLine pl={FLAGG} pts={lerp(17, 24, k)} reb={lerp(7, 9, k)} ast={lerp(3, 4, k)} hot={p >= 18 && p < 30} />
        <StatLine pl={LEBRON} pts={lerp(18, 23, k)} reb={6} ast={lerp(8, 10, k)} />
        <div className={`demo-toast ${p >= 18 && p < 34 ? "in" : ""}`}>🔥 Flagg hits a 3 · 21 PTS</div>
      </div>
      <div className="demo-game compact">
        <Avatar name={CLARK.name} src={CLARK.headshot} color={CLARK.color} size={36} />
        <div className="demo-grow">
          <strong>{CLARK.name}</strong>
          <span className="muted">Last game · W 92–85 vs LV</span>
        </div>
        <span className="demo-line">
          <b>31</b> PTS <b>11</b> AST <b>5</b> 3PM
        </span>
      </div>
    </div>
  );
}

function Team({ abbr, league, score, right }: { abbr: string; league: string; score: number; right?: boolean }) {
  return (
    <div className={`demo-team ${right ? "right" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${LOGO}/${league}/500/${abbr.toLowerCase()}.png`} alt="" width={34} height={34} />
      <span className="demo-abbr">{abbr}</span>
      <span className="demo-pts">{score}</span>
    </div>
  );
}

function StatLine({ pl, pts, reb, ast, hot }: { pl: typeof FLAGG; pts: number; reb: number; ast: number; hot?: boolean }) {
  return (
    <div className={`demo-statline ${hot ? "hot" : ""}`}>
      <Avatar name={pl.name} src={pl.headshot} color={pl.color} size={32} />
      <span className="demo-grow">
        <strong>{pl.short}</strong> <span className="muted">{pl.team}</span>
      </span>
      <span className="demo-line">
        <b>{pts}</b> PTS <b>{reb}</b> REB <b>{ast}</b> AST
      </span>
    </div>
  );
}

const AXES = ["PTS", "AST", "REB", "3P%", "FT%", "STL"];
const SEASON = [0.86, 0.95, 0.55, 0.62, 0.88, 0.6];
const CAREER = [0.78, 0.84, 0.5, 0.66, 0.84, 0.5];

function RadarScene({ p }: { p: number }) {
  const grow = clamp(p / 16);
  const size = 168;
  const c = size / 2;
  const r = c - 26;
  const pt = (v: number, i: number) => {
    const a = (Math.PI * 2 * i) / AXES.length - Math.PI / 2;
    return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v] as const;
  };
  const poly = (vals: number[], s: number) => vals.map((v, i) => pt(v * s, i).join(",")).join(" ");
  const tiles: [string, number][] = [
    ["PTS", 21.4],
    ["AST", 8.9],
    ["REB", 5.6],
    ["3P%", 36.2],
  ];
  return (
    <div className="demo-scene">
      <div className="demo-player">
        <Avatar name={CLARK.name} src={CLARK.headshot} color={CLARK.color} size={48} />
        <div className="demo-grow">
          <strong>{CLARK.name}</strong>
          <span className="muted">WNBA · {CLARK.meta}</span>
        </div>
        <span className="demo-track on">✓ Tracking</span>
      </div>
      <div className="demo-tiles">
        {tiles.map(([label, v]) => (
          <div key={label}>
            <b>{(v * clamp((p - 2) / 18)).toFixed(1)}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="demo-radar">
        <svg viewBox={`0 0 ${size} ${size}`} width="100%" aria-hidden>
          {[0.25, 0.5, 0.75, 1].map((ring) => (
            <polygon key={ring} points={poly(AXES.map(() => ring), 1)} className="radar-ring" />
          ))}
          {AXES.map((_, i) => {
            const [x, y] = pt(1, i);
            return <line key={i} x1={c} y1={c} x2={x} y2={y} className="radar-spoke" />;
          })}
          <polygon points={poly(CAREER, grow)} style={{ fill: "var(--accent2)", stroke: "var(--accent2)" }} fillOpacity={0.12} strokeWidth={1.5} />
          <polygon points={poly(SEASON, grow)} style={{ fill: "var(--accent)", stroke: "var(--accent)" }} fillOpacity={0.28} strokeWidth={2} strokeLinejoin="round" />
          {AXES.map((a, i) => {
            const [x, y] = pt(1.22, i);
            return (
              <text key={a} x={x} y={y} className="radar-label" textAnchor={Math.abs(x - c) < 4 ? "middle" : x > c ? "start" : "end"} dominantBaseline="middle">
                {a}
              </text>
            );
          })}
        </svg>
        <div className="legend">
          <span>
            <i style={{ background: "var(--accent)" }} />
            2026 season
          </span>
          <span>
            <i style={{ background: "var(--accent2)" }} />
            Career
          </span>
        </div>
      </div>
    </div>
  );
}
