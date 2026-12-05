"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LEAGUES } from "@player-radar/shared";
import { PlayerRow } from "@/components/PlayerRow";
import { Empty, ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { useAsync } from "@player-radar/shared/react";

export function SearchView() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const league = params.get("league") ?? "";
  const [text, setText] = useState(q);

  // Debounce typing into the URL so results are shareable and back-button friendly.
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => {
      const sp = new URLSearchParams();
      if (text) sp.set("q", text);
      if (league) sp.set("league", league);
      router.replace(`/search${sp.size ? `?${sp}` : ""}`);
    }, 300);
    return () => clearTimeout(t);
  }, [text, q, league, router]);

  const results = useAsync(() => (q.trim().length >= 2 ? api.search(q, league || undefined) : Promise.resolve([])), [q, league]);

  const setLeague = (l: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (l) sp.set("league", l);
    router.replace(`/search?${sp}`);
  };

  return (
    <>
      <section className="page-head">
        <h1>Find players</h1>
      </section>
      <input
        className="search-input"
        type="search"
        autoFocus
        placeholder="Search any athlete — e.g. Jokić, Mahomes, Ohtani"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="chip-row">
        <button className={`chip ${!league ? "active" : ""}`} onClick={() => setLeague("")}>
          All
        </button>
        {LEAGUES.map((l) => (
          <button key={l.key} className={`chip ${league === l.key ? "active" : ""}`} onClick={() => setLeague(l.key)}>
            {l.short}
          </button>
        ))}
      </div>

      {q.trim().length < 2 ? (
        <Empty title="Start typing to search">
          <p className="muted">Covers NBA, WNBA, NFL, MLB, NHL, college and soccer leagues worldwide.</p>
        </Empty>
      ) : results.error ? (
        <ErrorState error={results.error} onRetry={results.reload} />
      ) : results.loading ? (
        <Spinner label="Scanning" />
      ) : results.data?.length ? (
        <div className="list">
          {results.data.map((p) => (
            <PlayerRow key={`${p.league}:${p.id}`} player={p} />
          ))}
        </div>
      ) : (
        <Empty title={`No players found for “${q}”`} />
      )}
    </>
  );
}
