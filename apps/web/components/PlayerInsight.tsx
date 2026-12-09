"use client";

import type { PlayerRef } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { api } from "@/lib/api";

const ARROW = { up: "▲", down: "▼", steady: "▶" } as const;

/** StatLine Player Insight: a collapsible paragraph on form, profile and buzz. Hidden if it fails to load. */
export function PlayerInsight({ player }: { player: PlayerRef }) {
  const insight = useAsync(() => api.insight(player).catch(() => null), [player.sport, player.league, player.id]);
  const i = insight.data;
  if (!insight.loading && !i) return null;
  return (
    <details className="card insight">
      <summary>
        <h2 className="section-title">StatLine Player Insight</h2>
        {i ? (
          <span className={`insight-trend ${i.trend}`}>
            <span aria-hidden>{ARROW[i.trend]}</span> {i.label}
          </span>
        ) : (
          <span className="muted small">Loading…</span>
        )}
        <span className="insight-chevron" aria-hidden>›</span>
      </summary>
      {i && <p className="insight-text">{i.text}</p>}
    </details>
  );
}
