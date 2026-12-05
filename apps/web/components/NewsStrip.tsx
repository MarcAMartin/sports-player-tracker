"use client";

import { timeAgo, type NewsItem } from "@player-radar/shared";

/** A league's top headlines in one horizontally scrolling row (opens the story on ESPN). */
export function NewsStrip({ items }: { items: NewsItem[] }) {
  if (!items.length) return null;
  return (
    <div className="news-strip" role="list" aria-label="Top news">
      {items.map((n) => (
        <a key={n.id} role="listitem" href={n.url} target="_blank" rel="noopener noreferrer" className={`news-card ${n.kind}`}>
          {n.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={n.image} alt="" loading="lazy" />
          )}
          <span className="news-text">
            <span className="news-tag">
              {n.kind === "injury" ? "Injury" : n.kind === "preview" ? "Preview" : n.kind === "recap" ? "Recap" : "News"} · {timeAgo(n.published)}
            </span>
            <strong>{n.headline}</strong>
          </span>
        </a>
      ))}
    </div>
  );
}
