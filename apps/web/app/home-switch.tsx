"use client";

import { useEffect, type ReactNode } from "react";
import { useAuth } from "@player-radar/shared/react";
import { Spinner } from "@/components/States";
import { GamesView } from "./games-view";

/**
 * Home: signed-in users and guests get their Player Watch feed; everyone else (and crawlers) the public landing page.
 * A returning user's browser marks <html> with `has-session` before paint, so they see a spinner, not a flash of the landing page.
 */
export function HomeSwitch({ landing }: { landing: ReactNode }) {
  const { status } = useAuth();
  // Signed out (or the saved session expired): the landing page must show.
  useEffect(() => {
    if (status === "signedOut") document.documentElement.classList.remove("has-session");
  }, [status]);
  if (status === "signedIn" || status === "guest") return <GamesView />;
  if (status === "signedOut") return <>{landing}</>;
  return (
    <>
      <div className="landing-wait">
        <Spinner />
      </div>
      {landing}
    </>
  );
}
