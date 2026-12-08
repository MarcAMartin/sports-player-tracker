"use client";

import { useState, type ReactNode } from "react";
import {
  fieldPosition,
  isPlayerScore,
  periodName,
  matchupColors,
  type BoxScore,
  type GamePlay,
  type PlayerSummary,
  type ScoringPlay,
} from "@player-radar/shared";
import { setFoldOpen, useFoldOpen } from "@/lib/use-fold";
import { TeamLogo } from "./Avatar";

const ZONE = 9; // end zone width, % of the whole field
const x = (yd: number) => `${ZONE + (yd / 100) * (100 - 2 * ZONE)}%`;

/** Live football: down & distance, a field with the ball and the line to gain, and the last play. */
export function FieldSituation({ g }: { g: BoxScore }) {
  const sit = g.situation;
  if (!sit) return null;
  const [away, home] = g.teams;
  const offense = g.teams.find((t) => t.team.id === sit.possession);
  const pos = fieldPosition(g);
  return (
    <section className={`card field-card ${sit.isRedZone ? "red-zone" : ""}`}>
      <div className="field-head">
        <h2 className="section-title">
          <span className="live-dot" /> On the field
        </h2>
        {sit.isRedZone && <span className="red-zone-badge">Red zone</span>}
      </div>
      <div className="field-down">
        {offense && <TeamLogo src={offense.team.logo} alt="" size={28} />}
        <div>
          <b>
            {sit.downDistanceText ??
              (offense
                ? `${offense.team.abbreviation} ball${sit.possessionText ? ` at ${sit.possessionText}` : ""}`
                : (sit.possessionText ?? "Between plays"))}
          </b>
          {sit.drive && <p className="muted small">Drive: {sit.drive}</p>}
        </div>
      </div>
      {away && home && (
        <div className="gridiron" role="img" aria-label={sit.downDistanceText ?? "Field"}>
          <div className="end-zone" style={{ background: matchupColors(away.team, home.team).away, width: `${ZONE}%` }}>
            <span>{away.team.abbreviation}</span>
          </div>
          <div className="end-zone right" style={{ background: matchupColors(away.team, home.team).home, width: `${ZONE}%` }}>
            <span>{home.team.abbreviation}</span>
          </div>
          {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((yd) => (
            <div key={yd} className="yard-line" style={{ left: x(yd) }}>
              <span>{yd <= 50 ? yd : 100 - yd}</span>
            </div>
          ))}
          {pos?.lineToGain != null && pos.lineToGain > 0 && pos.lineToGain < 100 && (
            <div className="line-to-gain" style={{ left: x(pos.lineToGain) }} title="Line to gain" />
          )}
          {pos && (
            <div className="scrimmage" style={{ left: x(pos.ball) }}>
              {/* The 🏈 emoji centred on the line, pointing the way the offense is going. */}
              <span className={`football ${pos.offense === "away" ? "flip" : ""}`} aria-hidden>
                🏈
              </span>
            </div>
          )}
        </div>
      )}
      {sit.lastPlay && (
        <div>
          <span className="section-title small">Last play</span>
          <p className="muted small">{sit.lastPlay}</p>
        </div>
      )}
    </section>
  );
}

/** A card that folds down to its header: closed until opened, open/closed remembered per section. */
export function Fold({
  id,
  title,
  head,
  note,
  className = "",
  children,
}: {
  id: string;
  title: string;
  head?: ReactNode;
  note?: string;
  className?: string;
  children: ReactNode;
}) {
  const open = useFoldOpen(id);
  return (
    <section className={`card fold ${open ? "open" : ""} ${className}`}>
      <button className="fold-head" aria-expanded={open} aria-label={head ? title : undefined} onClick={() => setFoldOpen(id, !open)}>
        {head ?? <h2 className="fold-title">{title}</h2>}
        {note && <span className="muted small fold-note">{note}</span>}
        <span className="fold-chev" aria-hidden>
          ›
        </span>
      </button>
      {open && children}
    </section>
  );
}

/** "Q1", "P2", "OT", "1H"… for period pickers and play rows. */
function periodShort(sport: string, n: number): string {
  if (sport === "baseball") return String(n);
  if (sport === "soccer") return n === 1 ? "1H" : n === 2 ? "2H" : "ET";
  const regulation = sport === "hockey" ? 3 : 4;
  if (n <= regulation) return `${sport === "hockey" ? "P" : "Q"}${n}`;
  const ot = n - regulation;
  return ot === 1 ? "OT" : `${ot}OT`;
}

/**
 * Every score in the game, newest first, grouped by quarter / period; a player's own scores are
 * picked out. Folds up on the game page; long lists (basketball) go a period and ten scores at a time.
 */
export function ScoringPlays({
  g,
  player,
  title = "Scoring summary",
  fold = true,
}: {
  g: BoxScore;
  player?: Pick<PlayerSummary, "id" | "name" | "shortName">;
  title?: string;
  /** Folding card (game page); false draws it open (player page). */
  fold?: boolean;
}) {
  const plays = g.scoringPlays ?? [];
  const mine = player ? plays.filter((p) => isPlayerScore(p, player)) : [];
  const [picked, setPicked] = useState<"mine" | "all" | null>(null);
  const [period, setPeriod] = useState<number | null>(null);
  const [limit, setLimit] = useState(10);
  const [drives, setDrives] = useState<Set<string>>(() => new Set());
  if (!plays.length) return null;
  const toggleDrive = (id: string) =>
    setDrives((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const tab = picked ?? (mine.length ? "mine" : "all");
  const oldestFirst = tab === "mine" ? mine : plays;
  const periods = [...new Set(oldestFirst.map((p) => p.period))];
  const list = [...oldestFirst].reverse();
  const paged = list.length > 15 && periods.length > 1;
  const current = period != null && periods.includes(period) ? period : periods.at(-1)!;
  const inPeriod = paged ? list.filter((p) => p.period === current) : list;
  const shown = paged && inPeriod.length > limit ? inPeriod.slice(0, limit) : inPeriod;
  const groups: { period: number; plays: ScoringPlay[] }[] = [];
  for (const p of shown) {
    const last = groups.at(-1);
    if (last?.period === p.period) last.plays.push(p);
    else groups.push({ period: p.period, plays: [p] });
  }
  const [away, home] = g.teams;
  const body = (
    <>
      {player && mine.length > 0 && (
        <div className="seg" role="tablist" aria-label="Scoring plays">
          <button role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "active" : ""} onClick={() => setPicked("mine")}>
            {player.shortName ?? player.name} ({mine.length})
          </button>
          <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "active" : ""} onClick={() => setPicked("all")}>
            All ({plays.length})
          </button>
        </div>
      )}
      {paged && (
        <div className="seg" role="tablist" aria-label="Period">
          {periods.map((n) => (
            <button
              key={n}
              role="tab"
              aria-selected={n === current}
              className={n === current ? "active" : ""}
              onClick={() => {
                setPeriod(n);
                setLimit(10);
              }}
            >
              {periodShort(g.sport, n)}
            </button>
          ))}
        </div>
      )}
      {groups.map((grp) => (
        <div key={grp.period} className="score-group">
          <h3 className="section-title small">{periodName(g.sport, grp.period)}</h3>
          {grp.plays.map((p) => {
            const team = g.teams.find((t) => t.team.id === p.teamId)?.team;
            const isMine = !!player && tab === "all" && isPlayerScore(p, player);
            // Football: a score with a drive behind it opens to that drive's plays.
            const drive = p.drive && p.drive.plays.length > 1 ? p.drive : undefined;
            const open = !!drive && drives.has(p.id);
            const row = (
              <div className={`score-play ${isMine ? "mine" : ""}`}>
                <div className="score-kind">
                  <TeamLogo src={team?.logo} alt="" size={28} />
                  {p.type && <b>{p.type}</b>}
                </div>
                <div className="score-text">
                  <span>{p.text}</span>
                  <span className="dim small">{[p.clock, team?.abbreviation].filter(Boolean).join(" · ")}</span>
                  {drive && (
                    <span className="drive-toggle small">
                      {open ? "Hide drive ▴" : `Drive${drive.summary ? `: ${drive.summary}` : ` (${drive.plays.length} plays)`} ▾`}
                    </span>
                  )}
                </div>
                {p.awayScore != null && p.homeScore != null && (
                  <div className="score-after">
                    <span className={p.teamId === away?.team.id ? "" : "muted"}>
                      {away?.team.abbreviation} {p.awayScore}
                    </span>
                    <span className={p.teamId === home?.team.id ? "" : "muted"}>
                      {home?.team.abbreviation} {p.homeScore}
                    </span>
                  </div>
                )}
              </div>
            );
            if (!drive) return <div key={p.id}>{row}</div>;
            return (
              <div key={p.id}>
                <button className="score-drive-btn" aria-expanded={open} onClick={() => toggleDrive(p.id)}>
                  {row}
                </button>
                {open && <DrivePlays drive={drive} sport={g.sport} scoreId={p.id} />}
              </div>
            );
          })}
        </div>
      ))}
      {shown.length < inPeriod.length && (
        <button className="btn ghost small" onClick={() => setLimit((n) => n + 15)}>
          Show earlier ({inPeriod.length - shown.length})
        </button>
      )}
    </>
  );
  if (!fold)
    return (
      <section className="card scoring-plays">
        <h2 className="section-title">{title}</h2>
        {body}
      </section>
    );
  return (
    <Fold id="scoring" title={title} note={String(plays.length)} className="scoring-plays">
      {body}
    </Fold>
  );
}

/** The plays of a scoring drive, newest first: the score itself on top (in bold), back to the drive's first play. */
function DrivePlays({ drive, sport, scoreId }: { drive: NonNullable<ScoringPlay["drive"]>; sport: string; scoreId: string }) {
  const end = drive.plays.findIndex((pl) => pl.id === scoreId) + 1 || undefined;
  return (
    <ol className="drive-plays">
      {drive.plays
        .map((pl, i) => ({ pl, i }))
        // Nothing after the score (ESPN tacks on timeouts and the like), so the score sits on top.
        .slice(0, end)
        .reverse()
        .map(({ pl, i }) => (
          <li key={pl.id} className={pl.id === scoreId ? "score" : ""}>
            <span className="dim drive-n">{i + 1}</span>
            <span>
              <span className="drive-text">{pl.text}</span>
              {pl.clock && (
                <span className="dim small">
                  {" "}
                  {periodShort(sport, pl.period)} {pl.clock}
                </span>
              )}
            </span>
          </li>
        ))}
    </ol>
  );
}

/** Play-by-play, newest first, a dozen at a time: scores in bold with the score after them, the page's player picked out. */
export function PlayByPlay({ g, player }: { g: BoxScore; player?: Pick<PlayerSummary, "id" | "name" | "shortName"> }) {
  const plays = g.plays ?? [];
  const [count, setCount] = useState(12);
  if (!plays.length) return null;
  const [away, home] = g.teams;
  const isMine = (p: GamePlay) => !!player && isPlayerScore({ ...p, type: undefined }, player);
  return (
    <Fold id="plays" title="Plays" note={g.state === "in" ? "Live" : undefined} className="plays">
      <ol className="play-list">
        {plays.slice(0, count).map((p) => {
          const team = g.teams.find((t) => t.team.id === p.teamId)?.team;
          return (
            <li key={p.id} className={`play-row ${p.scoring ? "scoring" : ""} ${isMine(p) ? "mine" : ""}`}>
              <span className="play-when">
                <b>{p.period ? periodShort(g.sport, p.period) : ""}</b>
                {p.clock && <span className="dim">{p.clock}</span>}
              </span>
              <span className="play-logo">{team && <TeamLogo src={team.logo} alt="" size={20} />}</span>
              <span className="play-text">{p.text}</span>
              {p.scoring && p.awayScore != null && p.homeScore != null && <span className="play-score">{`${p.awayScore}-${p.homeScore}`}</span>}
            </li>
          );
        })}
      </ol>
      {plays.length > count && (
        <button className="btn ghost small" onClick={() => setCount((n) => n + 25)}>
          Show more
        </button>
      )}
      {away && home && <p className="dim small play-foot">Scores read {away.team.abbreviation}-{home.team.abbreviation}</p>}
    </Fold>
  );
}
