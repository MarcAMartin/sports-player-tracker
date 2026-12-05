"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWatchlist } from "@player-radar/shared/react";
import type { TodayGame } from "@player-radar/shared";
import { newScores, scoringCounts, useAlertsEnabled, type ScoreCounts } from "@/lib/alerts";
import { gameHref } from "@/lib/links";
import { Avatar } from "./Avatar";

const POLL_MS = 30_000;
const SEEN_KEY = "statline.alerts.seen";

interface Toast {
  id: string;
  title: string;
  body: string;
  href: string;
  game: TodayGame;
}

function scoreLine(g: TodayGame) {
  const away = g.competitors.find((c) => c.homeAway === "away") ?? g.competitors[0];
  const home = g.competitors.find((c) => c.homeAway === "home") ?? g.competitors[1];
  return [away, home]
    .filter(Boolean)
    .map((c) => `${c!.abbreviation} ${c!.score ?? ""}`.trim())
    .join(" – ");
}

/**
 * Watches the tracked players' live games while StatLine is open and pops an alert when one
 * of them scores: a touchdown, home run, goal, or a 20/30/40-point game. Uses a system
 * notification when allowed, and always shows one in the page.
 */
export function ScoringAlerts() {
  const enabled = useAlertsEnabled();
  const { entries, loadToday } = useWatchlist();
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Last counts per game; a game seen for the first time only sets the baseline.
  const seen = useRef<Record<string, ScoreCounts> | null>(null);

  useEffect(() => {
    if (!enabled || !entries.length) return;
    if (!seen.current) {
      try {
        seen.current = JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? "{}");
      } catch {
        seen.current = {};
      }
    }
    let stopped = false;
    const check = async () => {
      const now = Date.now();
      let games: TodayGame[];
      try {
        games = await loadToday({ from: new Date(now - 8 * 3_600_000).toISOString(), to: new Date(now + 3_600_000).toISOString() });
      } catch {
        return;
      }
      if (stopped) return;
      const memory = seen.current!;
      const fresh: Toast[] = [];
      for (const g of games) {
        if (g.state === "pre") continue;
        const counts = scoringCounts(g);
        const before = memory[g.id];
        memory[g.id] = counts;
        if (!before) continue;
        for (const s of newScores(before, counts)) {
          const title = `${g.player.name}: ${s.what}${s.count > 1 && !s.what.includes("game") ? ` (${s.count} today)` : ""}`;
          fresh.push({
            id: `${g.id}:${s.what}:${s.count}`,
            title,
            body: `${scoreLine(g)} · ${g.statusText}`,
            href: gameHref({ sport: g.player.sport, league: g.player.league, eventId: g.eventId }, g.player.id),
            game: g,
          });
        }
      }
      try {
        sessionStorage.setItem(SEEN_KEY, JSON.stringify(memory));
      } catch {}
      if (!fresh.length) return;
      setToasts((t) => [...t, ...fresh].slice(-4));
      for (const t of fresh) void notify(t);
    };
    void check();
    const id = setInterval(check, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [enabled, entries.length, loadToday]);

  // Each in-page alert closes itself after 8 seconds.
  useEffect(() => {
    if (!toasts.length) return;
    const id = setTimeout(() => setToasts((t) => t.slice(1)), 8_000);
    return () => clearTimeout(id);
  }, [toasts]);

  if (!toasts.length) return null;
  return (
    <div className="score-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <Link key={t.id} href={t.href} className="score-toast" onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>
          <Avatar name={t.game.player.name} src={t.game.player.headshot} color={t.game.player.team?.color} size={36} />
          <span>
            <strong>{t.title}</strong>
            <span className="muted small">{t.body}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

async function notify(t: Toast) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options: NotificationOptions = { body: t.body, icon: "/icon-192.png", badge: "/icon-192.png", tag: t.id, data: { url: t.href } };
  try {
    // Phones only show notifications through a service worker.
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) await reg.showNotification(t.title, options);
    else new Notification(t.title, options);
  } catch {
    // The in-page alert still shows.
  }
}
