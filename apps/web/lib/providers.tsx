"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AuthProvider, WatchlistProvider, useAuth } from "@player-radar/shared/react";
import { Nav } from "@/components/Nav";
import { Spinner } from "@/components/States";
import { api, browserStorage, session } from "./api";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider api={api} session={session} storage={browserStorage}>
      <AuthGate>{children}</AuthGate>
    </AuthProvider>
  );
}

/** Sends signed-out visitors to /login and signed-in users away from it. */
function AuthGate({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const onLogin = path === "/login";

  useEffect(() => {
    if (status === "signedOut" && !onLogin) router.replace("/login");
    if (status === "signedIn" && onLogin) router.replace("/");
  }, [status, onLogin, router]);

  if (status === "loading" || (status === "signedOut" && !onLogin) || (status === "signedIn" && onLogin)) {
    return (
      <main className="container">
        <Spinner />
      </main>
    );
  }
  if (onLogin) return <>{children}</>;

  return (
    // Re-mount per user so one account never sees another's tracked players.
    <WatchlistProvider key={user!.id} api={api}>
      <div className="shell">
        <Nav />
        <div className="shell-main">
          <main className="container">{children}</main>
          <footer className="footer">Data: ESPN public APIs · Served from your own Player Radar server</footer>
        </div>
      </div>
    </WatchlistProvider>
  );
}
