"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { initials } from "@player-radar/shared";
import { useAuth } from "@player-radar/shared/react";

const LINKS = [
  { href: "/", label: "Timeline" },
  { href: "/tracker", label: "Tracker" },
  { href: "/settings", label: "Settings" },
];

export function Nav() {
  const path = usePathname();
  const { user } = useAuth();
  return (
    <header className="nav">
      <div className="nav-inner">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden>
            <span />
          </span>
          <span className="brand-text">Player Radar</span>
        </Link>
        <nav>
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href) || (l.href === "/tracker" && (path.startsWith("/player") || path.startsWith("/browse")));
            return (
              <Link key={l.href} href={l.href} className={active ? "active" : ""}>
                {l.label}
              </Link>
            );
          })}
          {user && (
            <Link href="/settings" className="nav-avatar" title={user.email} aria-label="Account settings">
              {initials(user.name)}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
