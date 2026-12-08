"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { leagueLabel, playerKey, type PlayerSummary } from "@player-radar/shared";
import type { Filter, Sort } from "@/lib/use-filter";
import { setFoldOpen, useFoldOpen } from "@/lib/use-fold";
import { Avatar } from "./Avatar";

interface Props {
  /** Which page: the panel's open / closed state is remembered per page. */
  id: "tracker" | "watch";
  players: PlayerSummary[];
  filter: Filter;
  update: (patch: Partial<Filter>) => void;
  clear: () => void;
  /** Free-text search. */
  search?: boolean;
  /** Sort control next to the search (Tracker). */
  sortable?: boolean;
  /** Games: pick specific players to follow. */
  playerPicker?: boolean;
  shown?: number;
  /** Shown at the right end of the Filter row (the Tracker's Compact/Full toggle). */
  trailing?: ReactNode;
}

/** Multi-select filters: leagues, specific players, search and sort. */
export function FilterBar({ id, players, filter, update, clear, search = false, sortable = false, playerPicker = false, shown, trailing }: Props) {
  const leagues = useMemo(() => [...new Set(players.map((p) => p.league))], [players]);
  const active = filter.leagues.length > 0 || filter.players.length > 0 || filter.query.trim() !== "";
  const count = (filter.query.trim() ? 1 : 0) + (filter.leagues.length ? 1 : 0) + (filter.players.length ? 1 : 0);
  const foldId = `filter.${id}`;
  const open = useFoldOpen(foldId);

  const toggleLeague = (key: string) => {
    const next = filter.leagues.includes(key) ? filter.leagues.filter((l) => l !== key) : [...filter.leagues, key];
    // Drop picked players that the league filter now hides, so the two never contradict.
    const keepPlayers = next.length ? filter.players.filter((k) => next.includes(k.split(":")[0])) : filter.players;
    update({ leagues: next, players: keepPlayers });
  };

  if (players.length < 2) return null;

  return (
    <div className={`filter-bar ${open ? "open" : ""}`}>
      <div className="filter-toggle-row">
        <button className={`filter-toggle ${active || open ? "on" : ""}`} aria-expanded={open} onClick={() => setFoldOpen(foldId, !open)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Filter
          {count > 0 && <span className="filter-count">{count}</span>}
          <span className="filter-chev" aria-hidden>
            ›
          </span>
        </button>
        {active && shown != null && (
          <span className="muted small">
            {shown} of {players.length}
          </span>
        )}
        {active && (
          <button className="link small" onClick={clear}>
            Clear
          </button>
        )}
        {trailing && <div className="filter-trailing">{trailing}</div>}
      </div>
      {open && (
      <div className="filter-panel">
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
          {sortable && <select className="filter-sort" value={filter.sort} onChange={(e) => update({ sort: e.target.value as Sort })} aria-label="Sort">
            <option value="added">Recently added</option>
            <option value="name">Name A–Z</option>
            <option value="league">League</option>
          </select>}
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

      {playerPicker && filter.players.length > 0 && (
        <div className="filter-status">
          {filter.players.map((k) => {
            const p = players.find((x) => playerKey(x) === k);
            if (!p) return null;
            return (
              <button key={k} className="filter-pill" onClick={() => update({ players: filter.players.filter((x) => x !== k) })} aria-label={`Stop filtering to ${p.name}`}>
                {p.name} <span aria-hidden>×</span>
              </button>
            );
          })}
        </div>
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

/** Split a list by league when the filter calls for it (2+ leagues picked, or sorted by league). */
export function shouldGroupByLeague(f: Filter, sortable = true): boolean {
  return f.leagues.length > 1 || (sortable && f.sort === "league");
}

/**
 * The list with a league header ("NBA", "NFL") before each league's part, when `group` is on and
 * more than one league is present. Rendered flat so it works inside the page's grids.
 */
export function LeagueGroups<T>({
  items,
  league,
  group,
  order = [],
  render,
}: {
  items: T[];
  league: (item: T) => string;
  group: boolean;
  order?: string[];
  render: (item: T) => React.ReactNode;
}) {
  const leagues = [...new Set(items.map(league))];
  if (!group || leagues.length < 2) return <>{items.map(render)}</>;
  const rank = (l: string) => (order.includes(l) ? order.indexOf(l) : order.length);
  leagues.sort((a, b) => rank(a) - rank(b) || leagueLabel(a).localeCompare(leagueLabel(b)));
  return (
    <>
      {leagues.flatMap((l) => {
        const part = items.filter((x) => league(x) === l);
        return [
          <div key={`h-${l}`} className="league-head">
            <b>{leagueLabel(l)}</b>
            <span className="league-rule" />
            <span className="dim small">{part.length}</span>
          </div>,
          ...part.map(render),
        ];
      })}
    </>
  );
}
