"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { FeedCard, FeedRow } from "@/components/FeedCard";
import { LogoMark } from "@/components/Logo";
import { FilterBar, LeagueGroups, shouldGroupByLeague } from "@/components/FilterBar";
import { PlayerAutocomplete } from "@/components/PlayerAutocomplete";
import { ViewToggle } from "@/components/ViewToggle";
import { TopGames } from "@/components/TopGames";
import { useViewMode } from "@/lib/use-view-mode";
import { Empty, ErrorState, Spinner } from "@/components/States";
import { matchesFilter, useFilter } from "@/lib/use-filter";
import { leagueLabel, playerKey } from "@player-radar/shared";

export function TrackerView() {
  const { entries, revision, ready, mode, loadFeed, isFollowing } = useWatchlist();
  const feed = useAsync(() => loadFeed(), [revision], { keepPrevious: true });
  const { reload } = feed;
  const { filter, update, clear } = useFilter("tracker");
  const view = useViewMode();

  // Filter + sort the cards client-side (instant, even with a long list).
  const order = new Map(entries.map((e, i) => [playerKey(e), i]));
  const cards = (feed.data ?? [])
    // Hide a player the moment they're removed, before the refreshed feed arrives.
    .filter((c) => isFollowing(c.player) && matchesFilter(filter, c.player))
    .sort((a, b) =>
      filter.sort === "name"
        ? a.player.name.localeCompare(b.player.name)
        : filter.sort === "league"
          ? leagueLabel(a.player.league).localeCompare(leagueLabel(b.player.league)) || a.player.name.localeCompare(b.player.name)
          : (order.get(playerKey(a.player)) ?? 0) - (order.get(playerKey(b.player)) ?? 0),
    )
    // Players in a game right now go to the top (the chosen sort still applies within each part).
    .sort((a, b) => Number(b.game?.state === "in") - Number(a.game?.state === "in"));
  const liveCount = (feed.data ?? []).filter((c) => c.game?.state === "in" && isFollowing(c.player)).length;
  const anyLive = liveCount > 0;
  const every = anyLive ? 30_000 : 120_000;

  useEffect(() => {
    const id = setInterval(() => document.visibilityState === "visible" && reload(), every);
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reload, every]);

  return (
    <>
      {/* On phones Trending stays on the title line (other page heads stack). */}
      <section className="page-head page-head-inline">
        <div>
          <h1>{ready && entries.length === 0 ? "Add Player" : "Tracker"}</h1>
          {/* How many are in a game right now, under the title; the link opens Player Watch, where their live stat lines are. */}
          {liveCount > 0 ? (
            <p>
              <Link href="/" className="live-now-pill" aria-label={`${liveCount} playing now. Open Player Watch`}>
                <span className="live-dot" aria-hidden /> {liveCount} live now ›
              </Link>
            </p>
          ) : (
            entries.length === 0 && <p className="muted">Search for athletes to start tracking them.</p>
          )}
        </div>
        <div className="page-head-actions">
          <Link href="/tracker/trending" className="btn ghost trending-btn">
            <LogoMark /> Trending
          </Link>
          <Link href="/browse" className="btn ghost desktop-only">
            Browse teams →
          </Link>
        </div>
      </section>

      <PlayerAutocomplete autoFocus={ready && entries.length === 0} />

      {mode === "local" && entries.length > 0 && <GuestNote />}

      {/* Compact/Full sits at the right of the Filter row (or alone, on the right, with a single tracked player). */}
      {(feed.data?.length ?? 0) > 1 ? (
        <FilterBar id="tracker" players={entries} filter={filter} update={update} clear={clear} search sortable shown={cards.length} trailing={<ViewToggle />} />
      ) : (
        entries.length > 0 && (
          <div className="filter-trailing-alone desktop-only">
            <ViewToggle />
          </div>
        )
      )}

      {entries.length > 0 && (
        <p className="muted tracking-count">
          Tracking {entries.length} player{entries.length === 1 ? "" : "s"}
        </p>
      )}

      {feed.error && !feed.data ? (
        <ErrorState error={feed.error} onRetry={reload} />
      ) : !ready || (feed.loading && !feed.data) ? (
        <Spinner label="Loading your players" shape="blocks" />
      ) : feed.data && feed.data.length > 0 && cards.length === 0 ? (
        <Empty title="No tracked players match">
          <button className="btn" onClick={clear}>
            Clear filters
          </button>
        </Empty>
      ) : feed.data && feed.data.length > 0 ? (
        view === "list" ? (
          <div className="feed-list">
            <LeagueGroups
              items={cards}
              league={(card) => card.player.league}
              group={shouldGroupByLeague(filter)}
              order={filter.leagues}
              render={(card) => <FeedRow key={`${card.player.league}:${card.player.id}`} card={card} />}
            />
          </div>
        ) : (
          <div className="grid">
            <LeagueGroups
              items={cards}
              league={(card) => card.player.league}
              group={shouldGroupByLeague(filter)}
              order={filter.leagues}
              render={(card) => <FeedCard key={`${card.player.league}:${card.player.id}`} card={card} />}
            />
          </div>
        )
      ) : (
        <>
          <Empty title="You're not tracking anyone yet">
            <p className="muted">Type a name above (LeBron, Mahomes, Ohtani, McDavid, Caitlin Clark…) and hit + to track. Or open a game below and track players from its box score.</p>
          </Empty>
          <TopGames />
        </>
      )}

      <Link href="/browse" className="btn ghost block mobile-only">
        Browse teams & rosters →
      </Link>
    </>
  );
}

/** Reminds guests their list only lives in this browser. */
export function GuestNote() {
  return (
    <div className="guest-note">
      <span>You&apos;re browsing as a guest, so tracked players are saved in this browser only.</span>
      <Link href="/login" className="btn small primary">
        Create account to keep them
      </Link>
    </div>
  );
}
