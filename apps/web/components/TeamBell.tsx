"use client";

import { useState } from "react";
import { findLeague, type TeamRef } from "@player-radar/shared";
import { notificationsSupported, setAlertsEnabled } from "@/lib/alerts";
import { webPushSupported } from "@/lib/web-push";
import { isFollowedTeam, toggleFollowedTeam, useFollowedTeams } from "@/lib/followed-teams";

function Bell({ on }: { on: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

/**
 * Follow a team: an alert in this browser when each of its games starts (pushed by the server where
 * the browser supports Web Push, else while StatLine is open). Turning it on also turns alerts on and
 * asks for notification permission.
 */
export function TeamBell({ league, team }: { league: string; team: TeamRef }) {
  const on = isFollowedTeam(useFollowedTeams(), league, team.id);
  const [note, setNote] = useState<string>();
  const toggle = async () => {
    const sport = findLeague(league)?.sport;
    if (!sport) return;
    const now = toggleFollowedTeam({ league, sport, id: team.id, name: team.name, abbreviation: team.abbreviation, logo: team.logo, color: team.color });
    if (!now) return setNote(undefined);
    const perm = await setAlertsEnabled(true);
    setNote(
      perm === "granted"
        ? `You'll get an alert when each ${team.abbreviation ?? team.name} game starts${webPushSupported() ? "" : ", while StatLine is open in this browser"}.`
        : perm === "denied" || !notificationsSupported()
          ? "Notifications are blocked for this site, so game-start alerts will only show inside StatLine."
          : undefined,
    );
  };
  return (
    <div className="team-bell-wrap">
      <button
        className={`team-bell ${on ? "on" : ""}`}
        aria-pressed={on}
        onClick={toggle}
        title={on ? "Following: tap to stop game-start alerts" : "Follow: alert when each game starts"}
      >
        <Bell on={on} />
        {on ? "Following" : "Follow"}
      </button>
      {note && on && <p className="muted small team-bell-note">{note}</p>}
    </div>
  );
}
