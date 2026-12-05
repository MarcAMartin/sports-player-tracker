"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { leagueLabel, playerKey, type PlayerSummary } from "@player-radar/shared";
import type { Filter, Sort } from "@/lib/use-filter";
import { Avatar } from "./Avatar";

interface Props {
  players: PlayerSummary[];
  filter: Filter;
  update: (patch: Partial<Filter>) => void;
  clear: () => void;
  /** Tracker: free-text search + sort. */
  search?: boolean;
  /** Games: pick specific players to follow. */
  playerPicker?: boolean;
  shown?: number;
}

/** Multi-select filters: leagues, specific players, search and sort. */
export function FilterBar({ players, filter, update, clear, search = false, playerPicker = false, shown }: Props) {
  const leagues = useMemo(() => [...new Set(players.map((p) => p.league))], [players]);
  const active = filter.leagues.length > 0 || filter.players.length > 0 || filter.query.trim() !== "";

  const toggleLeague = (key: string) => {
    const next = filter.leagues.includes(key) ? filter.leagues.filter((l) => l !== key) : [...filter.leagues, key];
    // Drop picked players that the league filter now hides, so the two never contradict.
    const keepPlayers = next.length ? filter.players.filter((k) => next.includes(k.split(":")[0])) : filter.players;
    update({ leagues: next, players: keepPlayers });
  };

  if (players.length < 2) return null;

  return (
    <div className="filter-bar">
      {search && (
        <div className="filter-top">
          <label className="filter-search">
            <span aria-hidden>⌕</span>
            <input
              type="search"
              placeholder="Filter players"
              value={filter.query}
              onChange={(e) => update({ query: e.target.value })}
              aria-label="Filter tracked players"
            />
          </label>
          <select className="filter-sort" value={filter.sort} onChange={(e) => update({ sort: e.target.value as Sort })} aria-label="Sort">
            <option value="added">Recently added</option>
            <option value="name">Name A–Z</option>
            <option value="league">League</option>
          </select>
        </div>
      )}

      <div className="filter-row">
        <div className="chip-row" role="group" aria-label="Leagues">
          <button className={`chip ${filter.leagues.length === 0 ? "active" : ""}`} aria-pressed={filter.leagues.length === 0} onClick={() => update({ leagues: [] })}>
            All leagues
          </button>
          {leagues.map((l) => {
            const on = filter.leagues.includes(l);
            return (
              <button key={l} className={`chip ${on ? "active" : ""}`} aria-pressed={on} onClick={() => toggleLeague(l)}>
                {on && <span aria-hidden>✓ </span>}
                {leagueLabel(l)}
              </button>
            );
          })}
        </div>
        {playerPicker && <PlayerPicker players={players} filter={filter} update={update} />}
      </div>

      {(active || shown != null) && (
        <div className="filter-status">
          {playerPicker &&
            filter.players.map((k) => {
              const p = players.find((x) => playerKey(x) === k);
              if (!p) return null;
              return (
                <button key={k} className="filter-pill" onClick={() => update({ players: filter.players.filter((x) => x !== k) })} aria-label={`Stop filtering to ${p.name}`}>
                  {p.name} <span aria-hidden>×</span>
                </button>
              );
            })}
          {shown != null && active && (
            <span className="muted small">
              Showing {shown} of {players.length}
            </span>
          )}
          {active && (
            <button className="link small" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function PlayerPicker({ players, filter, update }: { players: PlayerSummary[]; filter: Filter; update: (p: Partial<Filter>) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const options = players
    .filter((p) => !filter.leagues.length || filter.leagues.includes(p.league))
    .filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const toggle = (k: string) =>
    update({ players: filter.players.includes(k) ? filter.players.filter((x) => x !== k) : [...filter.players, k] });

  return (
    <div className="picker" ref={ref}>
      <button className={`chip picker-btn ${filter.players.length ? "active" : ""}`} aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((o) => !o)}>
        {filter.players.length ? `Players · ${filter.players.length}` : "Players"} <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="picker-panel">
          <input autoFocus type="search" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a player" />
          <ul role="listbox" aria-multiselectable="true" aria-label="Players to show">
            {options.map((p) => {
              const k = playerKey(p);
              const on = filter.players.includes(k);
              return (
                <li key={k} role="option" aria-selected={on}>
                  <button className={on ? "on" : ""} onClick={() => toggle(k)}>
                    <span className="picker-check" aria-hidden>
                      {on ? "✓" : ""}
                    </span>
                    <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={28} />
                    <span className="picker-name">
                      {p.name}
                      <span className="muted small">
                        {[p.team?.abbreviation, leagueLabel(p.league)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {options.length === 0 && <li className="muted small picker-empty">No matches</li>}
          </ul>
          <div className="picker-foot">
            <button className="link small" onClick={() => update({ players: [] })} disabled={!filter.players.length}>
              Show everyone
            </button>
            <button className="btn small primary" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
