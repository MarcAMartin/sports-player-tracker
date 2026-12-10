"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { trendingLeagues, TRENDING_FORMULA, TRENDING_FORMULA_DETAIL, findLeague, type TrendingPlayer } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { LogoMark } from "@/components/Logo";
import { PlayerRow } from "@/components/PlayerRow";
import { Empty, ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { useLeagueOrder } from "@/lib/use-hidden-leagues";

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const fmt = (ymd: string) => day.format(new Date(`${ymd}T12:00:00Z`));

/** The week's top 25 trending players, all leagues or one (?league=nba). Rows open and track players. */
export function TrendingView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const league = findLeague(params.get("league") ?? "")?.key;
  const order = useLeagueOrder();
  const board = useAsync(() => api.trending(league), [league], { keepPrevious: true });
  const b = board.data;
  const stale = board.loading && b && (b.league ?? "") !== (league ?? "");

  const pick = (key?: string) => router.replace(key ? `${pathname}?league=${encodeURIComponent(key)}` : pathname, { scroll: false });

  return (
    <>
      <section className="page-head">
        <div>
          <Link href="/tracker" className="muted small back-link">
            ← Tracker
          </Link>
          <h1 className="trending-title">
            <LogoMark size={26} /> Trending
          </h1>
          <p className="muted">
            {b ? `Top 25 · ${fmt(b.from)} – ${fmt(b.to)}` : "The week's top 25 players"}
            {league ? ` · ${findLeague(league)?.short}` : " · All leagues"}
          </p>
        </div>
      </section>

      <div className="chip-row" role="group" aria-label="League">
        <button className={`chip ${!league ? "active" : ""}`} aria-pressed={!league} onClick={() => pick()}>
          All
        </button>
        {trendingLeagues(order).map((l) => (
          <button key={l.key} className={`chip ${league === l.key ? "active" : ""}`} aria-pressed={league === l.key} onClick={() => pick(l.key)}>
            {l.short}
          </button>
        ))}
      </div>

      <details className="trending-how muted small">
        <summary>
          <strong>How we rank:</strong> {TRENDING_FORMULA}
        </summary>
        <p>{TRENDING_FORMULA_DETAIL}</p>
      </details>

      {board.error && !b ? (
        <ErrorState error={board.error} onRetry={board.reload} />
      ) : !b ? (
        <Spinner label="Ranking this week's players" />
      ) : b.players.length === 0 && !stale ? (
        <Empty title="No games in the last 7 days">
          <p className="muted">{findLeague(league ?? "")?.short ?? "This league"} hasn&apos;t played this week. Pick another league.</p>
        </Empty>
      ) : (
        <div className={`list trending-list ${stale ? "is-stale" : ""}`}>
          {b.players.map((t) => (
            <TrendingRow key={`${t.player.league}:${t.player.id}`} t={t} />
          ))}
        </div>
      )}
    </>
  );
}

function TrendingRow({ t }: { t: TrendingPlayer }) {
  return (
    <PlayerRow
      player={t.player}
      lead={<span className="trend-rank">{t.rank}</span>}
      detail={
        <span className="trend-stats">
          <span>
            {t.games} GP
          </span>
          {t.stats.map((s) => (
            <span key={s.label}>
              <b>{s.value}</b> {s.label}
            </span>
          ))}
          {t.news > 0 && <span className="trend-news">{t.news} {t.news === 1 ? "story" : "stories"}</span>}
        </span>
      }
      stat={
        <span className="trend-score" title="Trend score (0-100)">
          {Math.round(t.score)}
        </span>
      }
    />
  );
}
