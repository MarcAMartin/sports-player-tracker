"use client";

import { useEffect, useRef } from "react";
import type { LeaderRow, PlayerDetail, StatHighlight } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { api } from "@/lib/api";
import { PlayerRow } from "./PlayerRow";
import { ErrorState, Spinner } from "./States";

/**
 * The league's top 25 for one of a player's stat tiles, in a modal. Each row is a normal player row
 * (open it, track it); the player whose card this is shows at the bottom, set apart, when they rank lower.
 */
export function LeaderboardDialog({ player, stat, onClose }: { player: PlayerDetail; stat: StatHighlight; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const board = useAsync(() => api.leaders(player, stat.name), [player.sport, player.league, player.id, stat.name]);

  // No close() on cleanup: closing fires onClose, which would undo StrictMode's re-run. Unmounting removes it.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const b = board.data;
  const row = (r: LeaderRow, me: boolean) => (
    <PlayerRow
      key={r.player.id}
      player={r.player}
      className={me ? "is-me" : undefined}
      onOpen={onClose}
      lead={<span className="lb-rank">{r.rankLabel}</span>}
      stat={<span className="lb-value">{r.value}</span>}
    />
  );

  return (
    <dialog
      ref={ref}
      className="leaderboard"
      aria-labelledby="lb-title"
      onClose={onClose}
      // A click on the backdrop lands on the <dialog> itself.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <header className="lb-head">
        <div>
          <h2 id="lb-title">{stat.displayName}</h2>
          <p className="muted small">
            {[b?.season, "Top 25", b && `${b.total} ranked`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <button type="button" className="lb-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      <div className="lb-body">
        {board.error ? (
          <ErrorState error={board.error} onRetry={board.reload} />
        ) : !b ? (
          <Spinner label="Loading leaders" />
        ) : (
          <div className="list">
            {b.rows.map((r) => row(r, r.player.id === player.id))}
            {b.player && (
              <>
                <div className="lb-gap" aria-hidden>
                  ⋯
                </div>
                {row(b.player, true)}
              </>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
