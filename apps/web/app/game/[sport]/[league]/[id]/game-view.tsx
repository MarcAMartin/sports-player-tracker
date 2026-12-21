"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import {
  fantasyBoard,
  gameTrending,
  formatGameDate,
  leagueLabel,
  liveLine,
  type BoxScore,
  type PlayerDetail,
  type PlayerSummary,
  type TodayStatLine,
  type BoxScoreCategory,
  type BoxScoreTeam,
  type TeamRef,
} from "@player-radar/shared";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { BetLine } from "@/components/BetLine";
import { FollowButton } from "@/components/FollowButton";
import { AdSlot } from "@/components/AdSlot";
import { CourtChart } from "@/components/CourtChart";
import { FieldSituation, Fold, PlayByPlay, ScoringPlays } from "@/components/GameFlow";
import { MatchPreview } from "./match-preview";
import { FantasyLine } from "../../../../games-view";
import { ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { playerHref, teamHref } from "@/lib/links";
import { TrendingList } from "@/components/TrendingList";
import { RefreshNote } from "@/components/RefreshNote";

/** Periods in a regulation game: 4 quarters, 3 periods, 2 halves (soccer, college basketball), 9 innings. */
function regulationPeriods(sport: string, league: string): number {
  if (sport === "hockey") return 3;
  if (sport === "soccer") return 2;
  if (sport === "baseball") return 9;
  if (sport === "basketball" && /college/.test(league)) return 2;
  return 4;
}

/** Column headers for the line score: quarters, periods, innings or halves (+ overtime). */
function periodLabels(sport: string, n: number): string[] {
  const regulation =
    sport === "hockey"
      ? 3
      : sport === "soccer"
        ? 2
        : sport === "baseball"
          ? Infinity
          : 4;
  return Array.from({ length: n }, (_, i) => {
    if (sport === "soccer") return i < 2 ? `${i + 1}H` : `ET${i - 1}`;
    if (i < regulation) return String(i + 1);
    const ot = i - regulation + 1;
    return sport === "hockey" && ot > 1 ? "SO" : ot === 1 ? "OT" : `${ot}OT`;
  });
}

export function GameView({ initial }: { initial?: BoxScore }) {
  const { sport, league, id } = useParams<{
    sport: string;
    league: string;
    id: string;
  }>();
  const search = useSearchParams();
  const highlight = search.get("player") ?? undefined;
  // Opened for a player (their card, profile or an alert): their name, this game's line and fantasy points go on top.
  const focused = !!highlight;
  const router = useRouter();
  const who = useAsync(
    () => (focused ? api.player({ sport, league, id: highlight! }) : Promise.resolve(null)),
    [focused, sport, league, highlight],
  );
  const game = useAsync(
    () => api.boxScore({ sport, league, eventId: id }),
    [sport, league, id],
    { keepPrevious: true, initial },
  );
  const { reload } = game;
  const live = game.data?.state === "in";

  // Live box scores refresh every 20 seconds.
  useEffect(() => {
    if (!live) return;
    const t = setInterval(reload, 20_000);
    return () => clearInterval(t);
  }, [live, reload]);

  useEffect(() => {
    const [a, h] = game.data?.teams ?? [];
    if (a && h)
      document.title = `${a.team.abbreviation} ${a.score ?? ""} @ ${h.team.abbreviation} ${h.score ?? ""} · StatLine`;
  }, [game.data]);

  if (game.error && !game.data)
    return <ErrorState error={game.error} onRetry={reload} />;
  if (!game.data) return <Spinner label="Loading box score" shape="game" />;

  return (
    <article className="game-page">
      <button
        className="link back-link"
        onClick={() =>
          window.history.length > 1 ? router.back() : router.push("/")
        }
      >
        ← Back
      </button>
      {focused && <PlayerFocus g={game.data} id={highlight!} detail={who.data ?? undefined} />}
      {/* Opened for one player (Player Watch, alerts) the page stays as it was; otherwise your tracked players in this game fold up here. */}
      {!focused && <YourPlayers g={game.data} />}
      {live && <RefreshNote interval={20_000} updatedAt={game.updatedAt} loading={game.loading} onRefresh={reload} />}
      <Scoreboard g={game.data} />
      {/* Sponsored slot between the score and the field / court / preview, as in the app. */}
      <AdSlot />
      {game.data.state === "pre" ? (
        <MatchPreview g={game.data} />
      ) : (
        <>
          <FieldSituation g={game.data} />
          <CourtChart g={game.data} />
          <ScoringPlays g={game.data} player={highlighted(game.data, highlight)} />
          <PlayByPlay g={game.data} player={highlighted(game.data, highlight)} />
          <GameTrending g={game.data} highlight={highlight} />
          <BoxScoreTables g={game.data} highlight={highlight} />
        </>
      )}
    </article>
  );
}

/** The player's own lines in this game's box score, one per category (Passing, Rushing…). */
function playerLines(g: BoxScore, id: string) {
  const lines: TodayStatLine[] = [];
  let athlete: BoxScore["teams"][number]["categories"][number]["athletes"][number] | undefined;
  let team: TeamRef | undefined;
  for (const t of g.teams)
    for (const cat of t.categories)
      for (const a of cat.athletes)
        if (a.id === id) {
          athlete ??= a;
          team ??= t.team;
          if (!a.didNotPlay && a.stats.length) lines.push({ category: cat.name, labels: cat.labels, values: a.stats });
        }
  return { athlete, team, lines };
}

/** The player the page was opened for, on top: name, this game's stat line and fantasy points (live). */
function PlayerFocus({ g, id, detail, flat }: { g: BoxScore; id: string; detail?: PlayerDetail | PlayerSummary; flat?: boolean }) {
  const { athlete, team, lines } = playerLines(g, id);
  const name = detail?.name ?? athlete?.name;
  if (!name) return null;
  const live = g.state === "in";
  const t = detail?.team ?? team;
  const jersey = detail?.jersey ?? athlete?.jersey;
  const p: PlayerSummary = { id, sport: g.sport, league: g.league, name, headshot: detail?.headshot ?? athlete?.headshot, team: t, position: detail?.position ?? athlete?.position };
  // Recording stats in this game means they're playing, whatever the pre-game report said.
  const inj = g.state !== "pre" && lines.length ? undefined : detail && "injury" in detail ? detail.injury : undefined;
  const sev = inj?.severity === "out" ? "out" : "warn";
  return (
    <section className={`focus-card ${flat ? "flat" : ""} ${live ? "live" : ""} ${inj ? `injured-${sev}` : ""}`} style={flat ? undefined : { borderTopColor: t?.color ? `#${t.color}` : undefined }}>
      <header className="focus-head">
        <Link href={playerHref(p)} className="focus-who">
          <Avatar name={name} src={p.headshot} color={t?.color} size={64} />
          <span>
            <strong className="focus-name">
              {name}
              {inj && <span className={`name-inj ${sev}`}>{inj.status}</span>}
            </strong>
            <span className="muted small">{[t?.abbreviation, p.position, jersey && `#${jersey}`].filter(Boolean).join(" · ")}</span>
          </span>
        </Link>
        <FollowButton player={p} compact />
      </header>
      {inj && (
        <div className={`today-injury ${sev}`}>
          <span aria-hidden>{sev === "out" ? "⛔" : "⚠️"}</span>
          <span>
            <b>{sev === "out" ? `${inj.status} for this game` : inj.status}</b>
            {[inj.side, inj.type].filter(Boolean).length ? ` · ${[inj.side, inj.type].filter(Boolean).join(" ")}` : ""}
          </span>
        </div>
      )}
      <span className={`focus-label ${live ? "live" : ""}`}>
        {live && <span className="live-dot" aria-hidden />}
        {live ? `This game · ${g.statusText}` : g.state === "post" ? "This game · Final" : "This game"}
      </span>
      {lines.length ? (
        lines.map((line, i) => (
          <div key={i} className="today-line">
            {line.category && lines.length > 1 && <span className="today-cat">{line.category}</span>}
            <div className="tl-stats">
              {liveLine(line.labels, line.values, 6).map((s) => (
                <span key={s.label}>
                  <b>{s.value}</b> {s.label}
                </span>
              ))}
            </div>
          </div>
        ))
      ) : (
        <p className="muted small">
          {g.state === "pre" ? "Hasn’t started yet" : athlete?.didNotPlay || inj?.severity === "out" ? "Not playing in this game" : live ? "No stats yet" : "No stats in this game"}
        </p>
      )}
      {g.sport === "football" && lines.length > 0 && <FantasyLine stats={lines} live={live} />}
    </section>
  );
}

/** Tracked players in this game: on either team, or in the box score (traded, or no saved team). */
function trackedInGame(g: BoxScore, entries: PlayerSummary[]): PlayerSummary[] {
  const teams = new Set(g.teams.map((t) => t.team.id));
  const inBox = new Set(g.teams.flatMap((t) => t.categories.flatMap((cat) => cat.athletes.map((a) => a.id))));
  return entries.filter((p) => p.league === g.league && ((p.team?.id && teams.has(p.team.id)) || inBox.has(p.id)));
}

/** Game opened from Games: your tracked players in it as overlapping circles with a count, folding open to each one's game card. */
function YourPlayers({ g }: { g: BoxScore }) {
  const { entries } = useWatchlist();
  const mine = trackedInGame(g, entries);
  if (!mine.length) return null;
  const label = mine.length === 1 ? mine[0].name : `${mine.length} of your players`;
  return (
    <Fold
      id="mine"
      title={label}
      className="your-players"
      head={
        <span className="yp-head">
          <span className="yp-stack">
            {mine.slice(0, 4).map((p) => (
              <Avatar key={p.id} name={p.name} src={p.headshot} color={p.team?.color} size={34} />
            ))}
            {mine.length > 4 && <span className="yp-more">+{mine.length - 4}</span>}
          </span>
          <b className="yp-label">{label}</b>
        </span>
      }
    >
      {mine.map((p) => (
        <TrackedFocus key={p.id} g={g} p={p} />
      ))}
    </Fold>
  );
}

/** One tracked player's card inside Your players (loads their injury / details when opened). */
function TrackedFocus({ g, p }: { g: BoxScore; p: PlayerSummary }) {
  const who = useAsync(() => api.player({ sport: g.sport, league: g.league, id: p.id }), [g.sport, g.league, p.id]);
  return <PlayerFocus g={g} id={p.id} detail={who.data ?? p} flat />;
}

/** The player the page was opened for (?player=), to pick out their scores. */
function highlighted(g: BoxScore, id?: string) {
  if (!id) return undefined;
  for (const t of g.teams)
    for (const cat of t.categories)
      for (const a of cat.athletes) if (a.id === id) return { id, name: a.name, shortName: a.shortName };
  return undefined;
}

function Scoreboard({ g }: { g: BoxScore }) {
  const [away, home] = g.teams;
  // Every regulation period from the start (2–4 at 0 in the 1st quarter), overtime as it comes; a finished game
  // shows what was played (7-inning doubleheaders).
  const played = Math.max(away?.linescores.length ?? 0, home?.linescores.length ?? 0);
  const labels = periodLabels(g.sport, g.state === "pre" ? 0 : g.state === "post" && played ? played : Math.max(played, regulationPeriods(g.sport, g.league)));
  const when = g.state === "pre" ? formatGameDate(g.date, true) : g.statusText;

  return (
    <section className={`card scoreboard ${g.state}`}>
      <div className="sb-row">
        <TeamSide league={g.league} t={away} final={g.state === "post"} />
        <div className="sb-mid">
          <span className={`sb-status ${g.state}`}>
            {g.state === "in" && <span className="live-dot" aria-hidden />}
            {when}
          </span>
          <span className="muted small">{leagueLabel(g.league)}</span>
        </div>
        <TeamSide league={g.league} t={home} final={g.state === "post"} right />
      </div>

      {labels.length > 0 && (
        <div className="table-wrap">
          <table className="stat-table linescore">
            <thead>
              <tr>
                <th />
                {labels.map((l, i) => (
                  <th key={i}>{l}</th>
                ))}
                <th>{g.sport === "baseball" ? "R" : "T"}</th>
              </tr>
            </thead>
            <tbody>
              {[away, home].filter(Boolean).map((t) => (
                <tr key={t!.team.id}>
                  <th scope="row">{t!.team.abbreviation}</th>
                  {labels.map((_, i) => (
                    <td key={i}>{t!.linescores[i] ?? "0"}</td>
                  ))}
                  <td>
                    <b>{t!.score}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <BetLine
        game={{
          state: g.state,
          odds: g.odds,
          competitors: g.teams.map((t) => ({
            id: t.team.id,
            abbreviation: t.team.abbreviation,
            score: t.score,
            homeAway: t.homeAway,
          })),
        }}
        showProvider
      />
      <p className="muted small sb-foot">
        {[g.state !== "pre" ? formatGameDate(g.date) : null, g.venue]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {/* Before the game the preview card says where to watch; once it's on, it's here. */}
      {g.state === "in" && g.broadcast && (
        <p className="small sb-watch">
          <span className="muted">Watch:</span> {g.broadcast}
        </p>
      )}
    </section>
  );
}

function TeamSide({
  league,
  t,
  final,
  right = false,
}: {
  league: string;
  t?: BoxScoreTeam;
  final: boolean;
  right?: boolean;
}) {
  if (!t) return <div />;
  const lost = final && t.winner === false;
  return (
    <div className={`sb-team ${right ? "right" : ""} ${lost ? "lost" : ""}`}>
      {/* The team chip opens the team's page (trending, schedule, roster). */}
      <Link href={teamHref(league, t.team.id)} className="sb-team-link" title={`${t.team.name} team page`}>
        <TeamLogo src={t.team.logo} alt="" size={52} />
        <div className="sb-team-text">
          <strong>
            {t.team.rank ? <small className="dim">{t.team.rank} </small> : null}
            {t.team.abbreviation}
            <span className="sb-chev" aria-hidden>›</span>
          </strong>
          <span className="muted small">{t.record ?? t.team.name}</span>
        </div>
      </Link>
      <span className="sb-score">{t.score ?? ""}</span>
    </div>
  );
}

/** Each squad ranked by impact in this game (the production score behind Trending), folded like Plays. */
function GameTrending({ g, highlight }: { g: BoxScore; highlight?: string }) {
  const teams = gameTrending(g);
  const [tab, setTab] = useState(0);
  if (!teams.some((t) => t.rows.length)) return null;
  const side = teams[tab] ?? teams[0];
  const rows = side.rows.map((r) => {
    const a = r.athlete;
    const player: PlayerSummary = { id: a.id, sport: g.sport, league: g.league, name: a.name, shortName: a.shortName, headshot: a.headshot, position: a.position, jersey: a.jersey, team: side.team };
    return { player, score: r.score, stats: r.stats };
  });
  return (
    <Fold id="trending" title="Trending" note={g.state === "in" ? "Live" : undefined} className="trending">
      <div className="seg" role="tablist" aria-label="Team">
        {teams.map((t, i) => (
          <button key={t.team.id} role="tab" aria-selected={tab === i} className={tab === i ? "active" : ""} onClick={() => setTab(i)}>
            <TeamLogo src={t.team.logo} alt="" size={20} /> {t.team.abbreviation ?? t.team.name}
          </button>
        ))}
      </div>
      <TrendingList key={tab} rows={rows} color={side.team.color} highlight={highlight} />
      <p className="dim small sq-foot">Ranked by impact in this game (the production score behind Trending), 100 = best in the game.</p>
    </Fold>
  );
}

function BoxScoreTables({ g, highlight }: { g: BoxScore; highlight?: string }) {
  const { isFollowing } = useWatchlist();
  const withHighlight = g.teams.findIndex((t) =>
    t.categories.some((c) => c.athletes.some((a) => a.id === highlight)),
  );
  const [tab, setTab] = useState(Math.max(0, withHighlight));
  const team = g.teams[tab];
  const hasStats = g.teams.some((t) => t.categories.length);

  if (!hasStats) {
    return (
      <section className="card">
        <p className="muted">
          {g.state === "pre"
            ? "The box score shows up here once the game starts."
            : "No box score available for this game."}
        </p>
      </section>
    );
  }

  return (
    <>
    <FantasyBoard g={g} isMine={(id) => id === highlight || isFollowing({ id, league: g.league })} />
    <section className="card boxscore">
      <div className="seg" role="tablist" aria-label="Team">
        {g.teams.map((t, i) => (
          <button
            key={t.team.id}
            role="tab"
            aria-selected={tab === i}
            className={tab === i ? "active" : ""}
            onClick={() => setTab(i)}
          >
            <TeamLogo src={t.team.logo} alt="" size={20} />{" "}
            {t.team.name || t.team.abbreviation}
          </button>
        ))}
      </div>
      {team?.categories.map((cat, i) => (
        <CategoryTable
          key={`${team.team.id}-${i}`}
          cat={cat}
          sport={g.sport}
          league={g.league}
          team={team.team}
          isMine={(id) =>
            id === highlight || isFollowing({ id, league: g.league })
          }
        />
      ))}
    </section>
    </>
  );
}

/** Football only: fantasy points for the game's top scorers, tracked players always shown. */
function FantasyBoard({ g, isMine }: { g: BoxScore; isMine: (id: string) => boolean }) {
  const [all, setAll] = useState(false);
  const rows = fantasyBoard(g);
  if (!rows.length) return null;
  const shown = all ? rows : rows.filter((r, i) => i < 8 || isMine(r.athlete.id));
  const live = g.state === "in";
  return (
    <section className={`card fantasy-board ${live ? "live" : ""}`}>
      <h2 className="section-title">
        {live && <span className="live-dot" aria-hidden />} Fantasy points{live ? " · live" : ""}
      </h2>
      <div className="table-wrap">
        <table className="stat-table box-table">
          <thead>
            <tr>
              <th>Player</th>
              <th title="Standard scoring">STD</th>
              <th title="Half point per reception">HALF</th>
              <th title="Point per reception">PPR</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ athlete: a, team, points }) => (
              <tr key={a.id} className={isMine(a.id) ? "mine" : ""}>
                <th scope="row">
                  <Link href={playerHref({ id: a.id, sport: g.sport, league: g.league })} className="fantasy-who">
                    {a.shortName ?? a.name} <span className="muted small">{[team.abbreviation, a.position].filter(Boolean).join(" · ")}</span>
                  </Link>
                </th>
                <td>{points.standard.toFixed(1)}</td>
                <td>{points.half.toFixed(1)}</td>
                <td>
                  <b key={points.ppr} className="fantasy-val">
                    {points.ppr.toFixed(1)}
                  </b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > shown.length || all ? (
        <button type="button" className="btn small ghost" onClick={() => setAll((v) => !v)}>
          {all ? "Show top players" : `Show all ${rows.length}`}
        </button>
      ) : null}
    </section>
  );
}

function CategoryTable({
  cat,
  sport,
  league,
  team,
  isMine,
}: {
  cat: BoxScoreCategory;
  sport: string;
  league: string;
  team: TeamRef;
  isMine: (id: string) => boolean;
}) {
  const splitBench =
    cat.athletes.some((a) => a.starter) &&
    cat.athletes.some((a) => a.starter === false);
  const cols = cat.labels.length + 1;
  return (
    <div className="box-cat">
      {cat.name && <h3 className="section-title">{cat.name}</h3>}
      <div className="table-wrap">
        <table className="stat-table box-table">
          <thead>
            <tr>
              <th>{splitBench ? "Starters" : "Player"}</th>
              {cat.labels.map((l, i) => (
                <th key={i} title={cat.descriptions?.[i]}>
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cat.athletes.map((a, i) => (
              <Fragment key={a.id + i}>
                {splitBench &&
                  i > 0 &&
                  cat.athletes[i - 1].starter &&
                  !a.starter && (
                    <tr className="box-divider">
                      <th scope="row" colSpan={cols}>
                        Bench
                      </th>
                    </tr>
                  )}
                <tr className={isMine(a.id) ? "mine" : ""}>
                  <th scope="row">
                    <span className="box-player-cell">
                    <FollowButton
                      compact
                      player={{
                        id: a.id,
                        sport,
                        league,
                        name: a.name,
                        shortName: a.shortName,
                        headshot: a.headshot,
                        position: a.position,
                        jersey: a.jersey,
                        team,
                      }}
                    />
                    <Link
                      href={playerHref({ id: a.id, sport, league })}
                      className="box-player"
                    >
                      <Avatar name={a.name} src={a.headshot} size={26} />
                      <span>{a.shortName ?? a.name}</span>
                      {a.position && (
                        <span className="muted">{a.position}</span>
                      )}
                    </Link>
                    </span>
                  </th>
                  {a.didNotPlay || !a.stats.length ? (
                    <td colSpan={cat.labels.length} className="muted dnp">
                      {a.reason
                        ? `DNP · ${a.reason.toLowerCase()}`
                        : "Did not play"}
                    </td>
                  ) : (
                    a.stats.map((v, j) => <td key={j}>{v}</td>)
                  )}
                </tr>
              </Fragment>
            ))}
            {cat.totals && (
              <tr className="box-totals">
                <th scope="row">Team</th>
                {cat.totals.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
