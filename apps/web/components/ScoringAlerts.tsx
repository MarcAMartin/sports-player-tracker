"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWatchlist } from "@player-radar/shared/react";
import type { ScoreboardGame, TodayGame } from "@player-radar/shared";
import { newScores, scoringCounts, useAlertsEnabled, type ScoreCounts } from "@/lib/alerts";
import { api } from "@/lib/api";
import { useFollowedTeams } from "@/lib/followed-teams";
import { useFollowedGames } from "@/lib/followed-games";
import { useWebPush, webPushActive } from "@/lib/web-push";
import { gameHref } from "@/lib/links";
import { Avatar, TeamLogo } from "./Avatar";

const POLL_MS = 30_000;
const SEEN_KEY = "statline.alerts.seen";

interface Toast {
  id: string;
  title: string;
  body: string;
  href: string;
  /** A player alert shows their photo; a team alert its logo. */
  player?: TodayGame["player"];
  logo?: string;
}

const STARTED_KEY = "statline.alerts.teamGames";

/** Today as YYYYMMDD in the viewer's time zone. */
function ymd(d = new Date()) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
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
  // Website push: the server sends alerts to this browser even with StatLine closed.
  useWebPush();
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
            player: g.player,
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

  // Followed teams (bell on the team page) and single games (bell on the match preview): one alert when each game starts.
  const teams = useFollowedTeams();
  const followedGames = useFollowedGames();
  const teamKey = [...teams.map((t) => `${t.league}:${t.id}`), ...followedGames.map((g) => `g:${g.league}:${g.eventId}`)].join(",");
  useEffect(() => {
    if (!enabled || (!teams.length && !followedGames.length)) return;
    // Last state seen per game; a game seen for the first time only counts if it just started.
    let states: Record<string, string> = {};
    try {
      states = JSON.parse(sessionStorage.getItem(STARTED_KEY) ?? "{}");
    } catch {}
    let stopped = false;
    const check = async () => {
      const leagues = [...new Set([...teams.map((t) => t.league), ...followedGames.map((g) => g.league)])];
      let games: ScoreboardGame[];
      try {
        games = await api.scoreboard(ymd(), leagues);
      } catch {
        return;
      }
      if (stopped) return;
      const fresh: Toast[] = [];
      for (const g of games) {
        const mine = teams.filter((t) => t.league === g.league && g.competitors.some((c) => c.id === t.id));
        const followed = followedGames.some((f) => f.league === g.league && f.eventId === g.eventId);
        if (!mine.length && !followed) continue;
        const before = states[g.id];
        states[g.id] = g.state;
        const justStarted = g.state === "in" && (before ? before === "pre" : Date.now() - Date.parse(g.date) < 10 * 60_000);
        if (!justStarted) continue;
        const away = g.competitors.find((c) => c.homeAway === "away") ?? g.competitors[0];
        const home = g.competitors.find((c) => c.homeAway === "home") ?? g.competitors[1];
        const names = mine.map((t) => g.competitors.find((c) => c.id === t.id)?.abbreviation ?? t.abbreviation ?? t.name);
        const matchup = `${away?.abbreviation} @ ${home?.abbreviation}`;
        const on = g.broadcast ? ` on ${g.broadcast}` : "";
        fresh.push({
          id: `team:${g.id}`,
          title: mine.length ? `${names.join(" & ")} game is on` : `${matchup} is on`,
          body: mine.length ? `${matchup} just started${on}` : `The game you follow just started${on}`,
          href: gameHref({ sport: g.sport, league: g.league, eventId: g.eventId }),
          logo: mine.length ? (g.competitors.find((c) => c.id === mine[0].id)?.logo ?? mine[0].logo) : (home ?? away)?.logo,
        });
      }
      try {
        sessionStorage.setItem(STARTED_KEY, JSON.stringify(states));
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
    // teamKey stands in for `teams` and `followedGames` (new arrays with the same entries don't restart the poll).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, teamKey]);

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
          {t.player ? (
            <Avatar name={t.player.name} src={t.player.headshot} color={t.player.team?.color} size={36} />
          ) : (
            <TeamLogo src={t.logo} alt="" size={36} />
          )}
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
  // Subscribed to website push: the server's push shows the system notification instead.
  if (webPushActive()) return;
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
