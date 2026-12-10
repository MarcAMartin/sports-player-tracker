"use client";

import { useEffect, useRef, useState } from "react";
import { moveLeague, orderLeagues, SPORT_EMOJI } from "@player-radar/shared";
import { setHiddenLeagues, setLeagueOrder, toggleHiddenLeague, useHiddenLeagues, useLeagueOrder } from "@/lib/use-hidden-leagues";

function Cog() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

/**
 * The cog on the Games page: pick which leagues show up there and in what order (remembered in this browser).
 */
export function LeagueSettings() {
  const hidden = useHiddenLeagues();
  const order = useLeagueOrder();
  const customOrder = order.length > 0;
  const leagues = orderLeagues(order);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const keys = leagues.map((l) => l.key);
  const move = (key: string, by: -1 | 1) => setLeagueOrder(moveLeague(keys, key, by));
  // Dragging a row over another puts it in that row's place.
  const dragOver = (key: string) => {
    if (!dragging || dragging === key) return;
    const out = keys.filter((k) => k !== dragging);
    out.splice(keys.indexOf(key), 0, dragging);
    setLeagueOrder(out);
  };
  const box = useRef<HTMLDivElement>(null);

  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", click);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const shownCount = leagues.filter((l) => !hidden.includes(l.key)).length;
  const hiddenCount = leagues.length - shownCount;

  return (
    <div className="league-settings" ref={box}>
      <button
        className={`icon-btn league-cog ${hiddenCount ? "has-hidden" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={hiddenCount ? `League settings (${hiddenCount} hidden)` : "League settings"}
        title="Choose leagues"
      >
        <Cog />
        {hiddenCount > 0 && <span className="league-cog-count">{hiddenCount}</span>}
      </button>
      {open && (
        <div className="league-panel" role="dialog" aria-label="Leagues">
          <div className="league-panel-head">
            <strong>Leagues</strong>
            <span className="muted small">
              {shownCount} of {leagues.length} shown
            </span>
          </div>
          <p className="muted small league-panel-hint">Drag or use the arrows to reorder.</p>
          <ul>
            {leagues.map((l, i) => {
              const on = !hidden.includes(l.key);
              const last = on && shownCount === 1; // keep at least one league
              return (
                <li
                  key={l.key}
                  className={dragging === l.key ? "dragging" : ""}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", l.key);
                    setDragging(l.key);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    dragOver(l.key);
                  }}
                  onDrop={(e) => e.preventDefault()}
                  onDragEnd={() => setDragging(null)}
                >
                  <span className="league-grip" aria-hidden>
                    ⋮⋮
                  </span>
                  <label className={last ? "disabled" : ""}>
                    <input type="checkbox" checked={on} disabled={last} onChange={() => toggleHiddenLeague(l.key)} aria-label={`Show ${l.name}`} />
                    <span aria-hidden>{SPORT_EMOJI[l.sport]}</span>
                    <span className="league-panel-short">{l.short}</span>
                    <span className="muted small">{l.name}</span>
                  </label>
                  <span className="league-move">
                    <button onClick={() => move(l.key, -1)} disabled={i === 0} aria-label={`Move ${l.name} up`} title="Move up">
                      ↑
                    </button>
                    <button onClick={() => move(l.key, 1)} disabled={i === leagues.length - 1} aria-label={`Move ${l.name} down`} title="Move down">
                      ↓
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="league-panel-foot">
            <button
              className="link small"
              onClick={() => {
                setHiddenLeagues([]);
                setLeagueOrder(null);
              }}
              disabled={!hiddenCount && !customOrder}
            >
              Reset to default
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
