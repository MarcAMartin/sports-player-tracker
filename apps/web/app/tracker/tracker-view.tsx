"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useAsync, useWatchlist } from "@player-radar/shared/react";
import { FeedCard } from "@/components/FeedCard";
import { PlayerAutocomplete } from "@/components/PlayerAutocomplete";
import { Empty, ErrorState, SkeletonCards } from "@/components/States";
import { api } from "@/lib/api";

export function TrackerView() {
  const { entries, ready } = useWatchlist();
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
          <h1>Tracker</h1>
          <p className="muted">
            {entries.length ? `Tracking ${entries.length} player${entries.length === 1 ? "" : "s"}` : "Search for athletes to start tracking them."}
          </p>
        </div>
        <Link href="/browse" className="btn ghost desktop-only">
          Browse teams →
        </Link>
      </section>

      <PlayerAutocomplete autoFocus={ready && entries.length === 0} />

      {feed.error && !feed.data ? (
        <ErrorState error={feed.error} onRetry={reload} />
      ) : !ready || (feed.loading && !feed.data) ? (
        <SkeletonCards />
      ) : feed.data && feed.data.length > 0 ? (
        <div className="grid">
          {feed.data.map((card) => (
            <FeedCard key={`${card.player.league}:${card.player.id}`} card={card} />
          ))}
        </div>
      ) : (
        <Empty title="You're not tracking anyone yet">
          <p className="muted">Type a name above (LeBron, Mahomes, Ohtani, McDavid, Caitlin Clark…) and hit + to track.</p>
        </Empty>
      )}

      <Link href="/browse" className="btn ghost block mobile-only">
        Browse teams & rosters →
      </Link>
    </>
  );
}
