import Link from "next/link";
import { LEAGUES, type ScoreboardGame } from "@player-radar/shared";
import { gameHref, leagueHref, teamHref } from "@/lib/links";
import { serverApi, soft } from "@/lib/server-api";
import { PLAY_STORE_URL } from "@/lib/stores";

/** Today in New York as the API's YYYYMMDD (US games are scheduled on Eastern time). */
function today(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return parts.replaceAll("-", "");
}

const FEATURES: [string, string][] = [
  ["Player Watch", "Follow the athletes you care about and see their latest stat line, next game and live performance in one feed."],
  ["Live scores and box scores", "Every game across the NBA, WNBA, NFL, MLB, NHL, college sports and soccer, with full box scores that update while games are live."],
  ["Season vs career", "Radar charts and stat tables compare each player's current season with their career, so a hot streak or a slump stands out."],
  ["Standings and schedules", "League standings, division races, playoff brackets and month-by-month schedules for every league we cover."],
  ["Card scanner to track players", "In the StatLine app, scan a sports card to add that player to your watch list."],
];

/**
 * What visitors who aren't signed in (and search and ad crawlers) see at mystatline.com: what StatLine is, today's
 * games and every league, all in the page's HTML so it reads without scripts.
 */
export async function Landing() {
  const games = (await soft(serverApi.scoreboard(today()))) ?? [];
  const byLeague = new Map<string, ScoreboardGame[]>();
  for (const g of games) byLeague.set(g.league, [...(byLeague.get(g.league) ?? []), g]);

  return (
    <div className="landing">
      <section className="landing-hero">
        <h1>
          Your players. <span className="accent">Every stat.</span> One feed.
        </h1>
        <p className="muted">
          StatLine is a sports player tracker for card collectors, fantasy owners and fans. Follow players across leagues and get live scores, game logs,
          next games and season-versus-career stats in one place.
        </p>
        <div className="landing-actions">
          <Link href="/login" className="btn primary">
            Create a free account
          </Link>
          <Link href="/games" className="btn">
            See today&apos;s games
          </Link>
        </div>
      </section>

      <section className="card">
        <h2>What you can do with StatLine</h2>
        <dl className="landing-features">
          {FEATURES.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd className="muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      {byLeague.size > 0 && (
        <section className="card">
          <h2>Today&apos;s games</h2>
          {[...byLeague].map(([league, list]) => {
            const l = LEAGUES.find((x) => x.key === league);
            return (
              <div key={league} className="landing-league">
                <h3>
                  <Link href={leagueHref(league)}>{l?.short ?? league.toUpperCase()}</Link>
                </h3>
                <ul>
                  {list.slice(0, 16).map((g) => {
                    const away = g.competitors.find((c) => c.homeAway === "away") ?? g.competitors[0];
                    const home = g.competitors.find((c) => c.homeAway === "home") ?? g.competitors[1];
                    const score = g.state === "pre" ? "" : ` ${away?.score ?? ""}-${home?.score ?? ""}`;
                    return (
                      <li key={g.id}>
                        <Link href={gameHref(g)}>
                          {away?.name ?? away?.abbreviation} at {home?.name ?? home?.abbreviation}
                          {score}
                        </Link>{" "}
                        <span className="muted">
                          {g.statusText}
                          {g.broadcast ? ` · ${g.broadcast}` : ""}
                        </span>
                        {away?.id && home?.id && (
                          <span className="landing-teams">
                            {" · "}
                            <Link href={teamHref(league, away.id)}>{away.abbreviation ?? away.name}</Link>
                            {" / "}
                            <Link href={teamHref(league, home.id)}>{home.abbreviation ?? home.name}</Link>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>
      )}

      <section className="card">
        <h2>Leagues</h2>
        <p className="muted">Standings, schedules and teams for every league StatLine covers.</p>
        <ul className="landing-leagues">
          {LEAGUES.map((l) => (
            <li key={l.key}>
              <Link href={leagueHref(l.key)}>{l.name}</Link> <span className="muted">({l.short})</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Get the app</h2>
        <p className="muted">
          StatLine is also an app, with live scoring alerts, home screen widgets and the card scanner. Your account and tracked players sync between
          the app and this website. The Android app is on Google Play now; the iPhone app is coming soon.
        </p>
        <p>
          <a className="btn primary" href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer">
            Get it on Google Play
          </a>
        </p>
        <p className="muted">
          <Link href="/privacy">Privacy policy</Link> · <Link href="/support">Support</Link>
        </p>
      </section>
    </div>
  );
}
