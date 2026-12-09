"use client";

import { useState } from "react";
import type { PlayerRef } from "@player-radar/shared";
import { useAsync } from "@player-radar/shared/react";
import { StatTable } from "@/components/StatTable";
import { api } from "@/lib/api";

/** Season-by-season career stats, one category at a time. Hidden when ESPN has none (e.g. soccer). */
export function CareerStats({ player }: { player: PlayerRef }) {
  const career = useAsync(() => api.career(player).catch(() => null), [player.sport, player.league, player.id]);
  const [tab, setTab] = useState(0);
  const cats = career.data?.categories ?? [];
  if (!career.loading && !cats.length) return null;
  const cat = cats[tab] ?? cats[0];
  return (
    <section className="card career">
      <h2 className="section-title">Career Stats</h2>
      {cats.length > 1 && (
        <div className="seg career-tabs" role="tablist" aria-label="Stat category">
          {cats.map((c, i) => (
            <button key={c.name} role="tab" aria-selected={tab === i} className={tab === i ? "active" : ""} onClick={() => setTab(i)}>
              {c.title}
            </button>
          ))}
        </div>
      )}
      {cat ? <StatTable table={cat.table} total="Career" /> : <p className="muted small">Loading…</p>}
    </section>
  );
}
