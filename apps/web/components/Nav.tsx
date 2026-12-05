"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { initials } from "@player-radar/shared";
import { useAuth } from "@player-radar/shared/react";
import { GearIcon, RadarIcon, TimelineIcon } from "./Icons";

const TABS: { href: string; label: string; icon: ReactNode }[] = [
  { href: "/", label: "Games", icon: <TimelineIcon /> },
  { href: "/tracker", label: "Tracker", icon: <RadarIcon /> },
  { href: "/settings", label: "Settings", icon: <GearIcon /> },
];

function isActive(href: string, path: string) {
  if (href === "/") return path === "/" || path.startsWith("/game/");
  if (href === "/tracker") return path.startsWith("/tracker") || path.startsWith("/player") || path.startsWith("/browse");
  return path.startsWith(href);
}

function Brand() {
  return (
    <Link href="/" className="brand">
      <span className="brand-mark" aria-hidden>
        <span />
      </span>
      <span className="brand-text">
        StatLine <span className="brand-sub">Player Tracker</span>
      </span>
    </Link>
  );
}

/**
 * The same three tabs everywhere: a sidebar on desktop, a bottom tab bar on phones
 * (CSS decides which one is visible).
 */
export function Nav() {
  const path = usePathname();
  const { user, status } = useAuth();
  const guest = status === "guest";

  return (
    <>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Main">
          {TABS.map((t) => {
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
        {guest && (
          <div className="sidebar-user guest">
            <span className="sidebar-user-text">
              <strong>Browsing as guest</strong>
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
        {guest && (
          <Link href="/login" className="btn small primary">
            Sign in
          </Link>
        )}
      </header>

      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => {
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
