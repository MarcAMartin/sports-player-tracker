"use client";

import { timeAgo, type NewsItem } from "@player-radar/shared";

export function NewsList({ items, compact = false }: { items: NewsItem[]; compact?: boolean }) {
  return (
    <ul className={`news-list ${compact ? "compact" : ""}`}>
      {items.map((n) => (
        <li key={n.id}>
          <a href={n.url} target="_blank" rel="noreferrer" className="news-item">
            {n.image && !compact && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={n.image} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} />
            )}
            <div>
              <h3>{n.headline}</h3>
              {n.description && !compact && <p>{n.description}</p>}
              <time dateTime={n.published}>{timeAgo(n.published)}</time>
            </div>
          </a>
        </li>
      ))}
    </ul>
  );
}
