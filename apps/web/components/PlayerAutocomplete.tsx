"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { LEAGUES, leagueLabel, type PlayerSummary } from "@player-radar/shared";
import { usePlayerSearch } from "@player-radar/shared/react";
import { api } from "@/lib/api";
import { playerHref } from "@/lib/links";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";

/** Search-as-you-type player picker with keyboard navigation (↑ ↓ Enter Esc). */
export function PlayerAutocomplete({ autoFocus = false }: { autoFocus?: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [league, setLeague] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const { results, loading, error, query } = usePlayerSearch(api, text, league);
  const suggestions = results.slice(0, 8);
  const q = text.trim();
  const showList = open && q.length >= 2;

  useEffect(() => {
    // pointerdown covers taps on phones as well as mouse clicks.
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const go = (p: PlayerSummary) => {
    setOpen(false);
    input.current?.blur();
    router.push(playerHref(p));
  };

  /** After tracking from the list: clear it, close it and put the phone keyboard away. */
  const tracked = (added: boolean) => {
    if (!added) return;
    setText("");
    setOpen(false);
    setActive(0);
    input.current?.blur();
  };

  return (
    <div className="autocomplete" ref={wrap}>
      <div className="autocomplete-bar">
        <span className="autocomplete-icon" aria-hidden>
          ⌕
        </span>
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && suggestions[active] ? `${listId}-${active}` : undefined}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="Add a player: start typing a name…"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, suggestions.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && suggestions[active]) {
              e.preventDefault();
              go(suggestions[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {loading && <span className="mini-spinner" aria-label="Searching" />}
        <select aria-label="League" value={league} onChange={(e) => setLeague(e.target.value)}>
          <option value="">All leagues</option>
          {LEAGUES.map((l) => (
            <option key={l.key} value={l.key}>
              {l.short}
            </option>
          ))}
        </select>
      </div>

      {showList && (
        <ul className="autocomplete-list" id={listId} role="listbox">
          {error ? (
            <li className="autocomplete-note error">{error.message}</li>
          ) : suggestions.length === 0 ? (
            <li className="autocomplete-note">{loading || query !== q ? "Searching…" : `No players match “${q}”`}</li>
          ) : (
            suggestions.map((p, i) => (
              <li
                key={`${p.league}:${p.id}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? "active" : ""}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(p)}
              >
                <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={36} />
                <div className="ac-text">
                  <strong>{highlight(p.name, q)}</strong>
                  <span className="muted">
                    {[p.position, p.team?.abbreviation ?? p.team?.name, leagueLabel(p.league)].filter(Boolean).join(" · ")}
                  </span>
                </div>
                <FollowButton player={p} compact onToggled={tracked} />
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/** Bold the part of the name that matches what was typed. */
function highlight(name: string, q: string) {
  const i = name.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0 || !q) return name;
  return (
    <>
      {name.slice(0, i)}
      <mark>{name.slice(i, i + q.length)}</mark>
      {name.slice(i + q.length)}
    </>
  );
}
