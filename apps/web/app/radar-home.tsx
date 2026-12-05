"use client";

import Link from "next/link";
import { useEffect } from "react";
import { FeedCard } from "@/components/FeedCard";
import { Empty, ErrorState, SkeletonCards } from "@/components/States";
import { api } from "@/lib/api";
import { useAsync } from "@player-radar/shared/react";
import { useWatchlist } from "@player-radar/shared/react";

const SUGGESTIONS = ["LeBron James", "Patrick Mahomes", "Shohei Ohtani", "Connor McDavid", "Caitlin Clark", "Lionel Messi"];

export function RadarHome() {
  const { entries, ready } = useWatchlist();
  // Re-fetch the feed whenever the set of followed players changes.
  const signature = entries.map((e) => `${e.league}:${e.id}`).join(",");
  const feed = useAsync(() => api.feed(), [signature], { keepPrevious: true });
  const { reload } = feed;

  useEffect(() => {
    const id = setInterval(reload, 120_000);
    return () => clearInterval(id);
  }, [reload]);

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Your Radar</h1>
          <p className="muted">
            {entries.length > 0
              ? `Tracking ${entries.length} player${entries.length === 1 ? "" : "s"} · refreshes every 2 minutes`
              : "Latest stats, games and news for the players you track."}
          </p>
        </div>
        <Link href="/search" className="btn primary">
          + Add players
        </Link>
      </section>

      {feed.error ? (
        <ErrorState error={feed.error} onRetry={feed.reload} />
      ) : !ready || (feed.loading && !feed.data) ? (
        <SkeletonCards />
      ) : feed.data && feed.data.length > 0 ? (
        <div className="grid">
          {feed.data.map((card) => (
            <FeedCard key={`${card.player.league}:${card.player.id}`} card={card} />
          ))}
        </div>
      ) : (
        <Empty title="Your radar is empty">
          <p className="muted">Search for an athlete and hit “Track” to see them here. Try:</p>
          <div className="chip-row center">
            {SUGGESTIONS.map((s) => (
              <Link key={s} className="chip" href={`/search?q=${encodeURIComponent(s)}`}>
                {s}
              </Link>
            ))}
          </div>
        </Empty>
      )}
    </>
  );
}
