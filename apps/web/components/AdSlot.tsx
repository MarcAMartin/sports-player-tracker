"use client";

import { useEffect, useRef } from "react";
import { ADSENSE_CLIENT } from "@/lib/adsense";

/**
 * The game-page ad unit, created in AdSense (Ads > By ad unit > Display ads) once Google approves
 * mystatline.com. Until it's set the slot draws nothing.
 */
const GAME_SLOT = process.env.NEXT_PUBLIC_ADSENSE_GAME_SLOT ?? "";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/** A banner-height AdSense slot under the scoreboard; hidden when there's no unit or nothing to fill it. */
export function AdSlot() {
  const pushed = useRef(false);
  useEffect(() => {
    if (!GAME_SLOT || pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {}
  }, []);
  if (!GAME_SLOT) return null;
  return (
    <aside className="ad-slot" aria-label="Advertisement">
      <span className="ad-tag">Ad</span>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={GAME_SLOT}
        data-ad-format="horizontal"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
