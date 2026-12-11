"use client";

import { useState } from "react";
import { isFollowedGame, type BoxScore } from "@player-radar/shared";
import { notificationsSupported, setAlertsEnabled } from "@/lib/alerts";
import { webPushSupported } from "@/lib/web-push";
import { toggleFollowedGame, useFollowedGames } from "@/lib/followed-games";

function Bell({ on }: { on: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

/** "BLU @ VMI" (away first). */
export const gameName = (g: BoxScore) => g.teams.map((t) => t.team.abbreviation ?? t.team.name).join(" @ ");

/**
 * Follow one game from its match preview: an alert in this browser when it starts. Turning it on
 * also turns alerts on and asks for notification permission, like the team bell.
 */
export function GameBell({ g }: { g: BoxScore }) {
  const on = isFollowedGame(useFollowedGames(), g.league, g.eventId);
  const [note, setNote] = useState<string>();
  const name = gameName(g);
  const toggle = async () => {
    const now = toggleFollowedGame({ league: g.league, sport: g.sport, eventId: g.eventId, name, date: g.date });
    if (!now) return setNote(undefined);
    const perm = await setAlertsEnabled(true);
    setNote(
      perm === "granted"
        ? `You'll get an alert when ${name} starts${webPushSupported() ? "" : ", while StatLine is open in this browser"}.`
        : perm === "denied" || !notificationsSupported()
          ? "Notifications are blocked for this site, so the alert will only show inside StatLine."
          : undefined,
    );
  };
  return (
    <div className="game-bell">
      <div className="game-bell-row">
        <span className="muted small">{on ? "We'll tell you when this game starts" : "Get an alert when this game starts"}</span>
        <button
          className={`team-bell ${on ? "on" : ""}`}
          aria-pressed={on}
          onClick={toggle}
          title={on ? "Alert on: tap to turn it off" : "Alert me when this game starts"}
        >
          <Bell on={on} />
          {on ? "Alert on" : "Alert me"}
        </button>
      </div>
      {note && on && <p className="muted small team-bell-note">{note}</p>}
    </div>
  );
}
