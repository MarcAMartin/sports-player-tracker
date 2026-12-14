"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { initials } from "@player-radar/shared";
import { useAuth, useWatchlist } from "@player-radar/shared/react";
import { Logo } from "./Logo";
import { useFoldOpen } from "@/lib/use-fold";

/** Settings → Tabs: set when the Games tab is turned off (stored like the folds, in this browser). */
export const HIDE_GAMES = "tabs.hide-games";
import { GearIcon, RadarIcon, ScoreboardIcon, TimelineIcon } from "./Icons";

const TABS: { href: string; label: string; icon: ReactNode }[] = [
  { href: "/", label: "Player Watch", icon: <TimelineIcon /> },
  { href: "/games", label: "Games", icon: <ScoreboardIcon /> },
  { href: "/tracker", label: "Tracker", icon: <RadarIcon /> },
  { href: "/settings", label: "Settings", icon: <GearIcon /> },
];

function isActive(href: string, path: string) {
  if (href === "/") return path === "/";
  if (href === "/games") return path.startsWith("/games") || path.startsWith("/game/");
  if (href === "/tracker") return path.startsWith("/tracker") || path.startsWith("/player") || path.startsWith("/browse");
  return path.startsWith(href);
}

function Brand() {
  return (
    <Link href="/" className="brand">
      <Logo size={30} />
      <span className="brand-text">
        StatLine <span className="brand-sub">Sports Player Tracker</span>
      </span>
    </Link>
  );
}

/**
 * The same tabs everywhere: a sidebar on desktop, a bottom tab bar on phones
 * (CSS decides which one is visible).
 */
export function Nav() {
  const path = usePathname();
  const { entries, ready } = useWatchlist();
  // Until someone is tracked, the Tracker tab is where you add players.
  // Settings → Tabs can hide Games.
  const hideGames = useFoldOpen(HIDE_GAMES);
  const tabs = TABS.filter((t) => !(hideGames && t.href === "/games")).map((t) => (t.href === "/tracker" && ready && entries.length === 0 ? { ...t, label: "Add Player" } : t));
  const { user, status } = useAuth();
  const guest = status === "guest";
  // Reading a public page without an account.
  const visitor = status === "signedOut";

  return (
    <>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Main">
          {tabs.map((t) => {
            const active = isActive(t.href, path);
            return (
              <Link key={t.href} href={t.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
                {t.icon}
                <span>{t.label}</span>
              </Link>
            );
          })}
        </nav>
        {user && (
          <Link href="/settings" className="sidebar-user">
            <span className="nav-avatar">{initials(user.name)}</span>
            <span className="sidebar-user-text">
              <strong>{user.name}</strong>
              <span className="muted">{user.email}</span>
            </span>
          </Link>
        )}
        {(guest || visitor) && (
          <div className="sidebar-user guest">
            <span className="sidebar-user-text">
              <strong>{guest ? "Browsing as guest" : "Track your players"}</strong>
              <span className="muted">Sign in to sync your players</span>
            </span>
            <Link href="/login" className="btn small primary">
              Sign in
            </Link>
          </div>
        )}
      </aside>

      <header className="topbar">
        <Brand />
        {user && (
          <Link href="/settings" className="nav-avatar" aria-label="Account settings">
            {initials(user.name)}
          </Link>
        )}
        {(guest || visitor) && (
          <Link href="/login" className="btn small primary">
            Sign in
          </Link>
        )}
      </header>

      <nav className="tabbar" aria-label="Main">
        {tabs.map((t) => {
          const active = isActive(t.href, path);
          return (
            <Link key={t.href} href={t.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
              {t.icon}
              <span>{t.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
