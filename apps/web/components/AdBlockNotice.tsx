"use client";

import { useEffect, useState } from "react";
import { ADSENSE_CLIENT } from "@/lib/adsense";
import { useInstall } from "@/lib/install";
import { Logo } from "./Logo";

const DISMISSED_KEY = "statline.adblock.dismissed";
/** After "Not now", ask again a week later. */
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const AD_SCRIPT = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;

function snoozed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return !!at && Date.now() - at < SNOOZE_MS;
  } catch {
    return false;
  }
}

/** True when a blocker hides ad-looking elements or stops the AdSense script from loading. */
async function adsBlocked(): Promise<boolean> {
  const bait = document.createElement("div");
  bait.className = "adsbox ad-banner ad-unit pub_300x250 textads";
  bait.setAttribute("aria-hidden", "true");
  bait.style.cssText = "position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;";
  bait.innerHTML = "&nbsp;";
  document.body.appendChild(bait);
  await new Promise((r) => setTimeout(r, 300));
  const style = getComputedStyle(bait);
  const hidden = bait.offsetHeight === 0 || style.display === "none" || style.visibility === "hidden";
  bait.remove();
  if (hidden) return true;
  try {
    await fetch(AD_SCRIPT, { method: "HEAD", mode: "no-cors", cache: "no-store" });
    return false;
  } catch {
    return true;
  }
}

/** A friendly note, shown when an ad blocker is on, that ads keep My StatLine free. */
export function AdBlockNotice() {
  const install = useInstall();
  const [blocked, setBlocked] = useState(false);
  const [closed, setClosed] = useState(true);

  useEffect(() => {
    if (snoozed()) return;
    setClosed(false);
    // Check once the page has settled, and not while offline (that looks like a blocker too).
    const t = setTimeout(() => {
      if (!navigator.onLine) return;
      adsBlocked().then(setBlocked, () => {});
    }, 3000);
    return () => clearTimeout(t);
  }, []);

  // On phones the home-screen banner sits in the same spot: let that one go first.
  const phone = install.platform === "ios" || install.platform === "android";
  const installShowing = phone && !install.dismissed && !install.standalone;
  if (!blocked || closed || installShowing) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {}
    setClosed(true);
  };

  return (
    <div className="install-sheet adblock-sheet" role="dialog" aria-label="Ads keep My StatLine free">
      <button type="button" className="install-close" aria-label="Dismiss" onClick={dismiss}>
        ×
      </button>
      <div className="install-row">
        <span className="install-logo">
          <Logo size={44} />
        </span>
        <span className="install-text">
          <strong>Ads keep My StatLine free</strong>
          <span>
            Looks like you're using an ad blocker. A few ads pay for the live scores, alerts and stats, so we never charge
            you. Please consider allowing ads on mystatline.com.
          </span>
        </span>
      </div>
      <div className="install-actions">
        <button type="button" className="btn small ghost" onClick={dismiss}>
          Not now
        </button>
        <button type="button" className="btn small primary" onClick={() => window.location.reload()}>
          I've allowed ads
        </button>
      </div>
    </div>
  );
}
