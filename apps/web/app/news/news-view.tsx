"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { LEAGUES } from "@player-radar/shared";
import { NewsList } from "@/components/NewsList";
import { ErrorState, Spinner } from "@/components/States";
import { api } from "@/lib/api";
import { useAsync } from "@player-radar/shared/react";

export function NewsView() {
  const router = useRouter();
  const league = useSearchParams().get("league") ?? "";
  const news = useAsync(() => api.news(league || undefined), [league]);

  return (
    <>
      <section className="page-head">
        <h1>Headlines</h1>
      </section>
      <div className="chip-row">
        <button className={`chip ${!league ? "active" : ""}`} onClick={() => router.replace("/news")}>
          Top
        </button>
        {LEAGUES.map((l) => (
          <button key={l.key} className={`chip ${league === l.key ? "active" : ""}`} onClick={() => router.replace(`/news?league=${l.key}`)}>
            {l.short}
          </button>
        ))}
      </div>
      {news.error ? <ErrorState error={news.error} onRetry={news.reload} /> : news.loading ? <Spinner /> : <NewsList items={news.data ?? []} />}
    </>
  );
}
