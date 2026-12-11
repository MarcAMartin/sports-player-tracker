"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AuthProvider, WatchlistProvider, useAuth, useWatchlist } from "@player-radar/shared/react";
import { Nav } from "@/components/Nav";
import { InstallPrompt } from "@/components/InstallPrompt";
import { ScoringAlerts } from "@/components/ScoringAlerts";
import { Spinner } from "@/components/States";
import { api, browserStorage, guestWatchlist, session } from "./api";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider api={api} session={session} storage={browserStorage}>
      <AuthGate>{children}</AuthGate>
    </AuthProvider>
  );
}

const PUBLIC_PATHS = ["/privacy", "/support"];

/** Sends signed-out visitors to /login and signed-in users away from it. Guests can go anywhere. */
function AuthGate({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const onLogin = path === "/login";
  // The privacy policy and support pages are public (app stores and reviewers link to them).
  const isPublic = PUBLIC_PATHS.includes(path);

  useEffect(() => {
    if (status === "signedOut" && !onLogin && !isPublic) router.replace("/login");
    if (status === "signedIn" && onLogin) router.replace("/");
  }, [status, onLogin, isPublic, router]);

  if (isPublic) return <>{children}</>;
  if (status === "loading" || (status === "signedOut" && !onLogin) || (status === "signedIn" && onLogin)) {
    return (
      <main className="container">
        <Spinner />
      </main>
    );
  }
  if (onLogin) return <>{children}</>;

  return (
    // Re-mount per user so one account never sees another's tracked players. Guests keep their
    // list in this browser; it moves into the account the first time they sign in.
    <WatchlistProvider
      key={user?.id ?? "guest"}
      api={api}
      local={status === "guest" ? guestWatchlist : undefined}
      carryOver={status === "signedIn" ? guestWatchlist : undefined}
    >
      <div className="shell">
        <Nav />
        <div className="shell-main">
          <main className="container">{children}</main>
          <footer className="footer">Data: public sports data feeds</footer>
        </div>
      </div>
      <WatchlistSync />
      <ScoringAlerts />
      <InstallPrompt />
    </WatchlistProvider>
  );
}

/**
 * Signed in, the tracked list lives on the server: pick up players added or removed in the app or
 * another tab every 2 minutes while this tab is visible, and right away when it becomes visible again.
 * (Guest lists sync between tabs through the storage event instead.)
 */
function WatchlistSync() {
  const { mode, refresh } = useWatchlist();
  useEffect(() => {
    if (mode !== "account") return;
    const tick = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const id = setInterval(tick, 120_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [mode, refresh]);
  return null;
}
