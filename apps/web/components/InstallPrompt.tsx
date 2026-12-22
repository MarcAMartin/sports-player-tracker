"use client";

import { useEffect, useState } from "react";
import { dismissInstall, installSteps, promptInstall, useInstall } from "@/lib/install";
import { Logo } from "./Logo";
import { PLAY_STORE_URL } from "@/lib/stores";

/** One-time banner on phones: Google Play on Android, add to home screen on iPhone. */
export function InstallPrompt() {
  const { canPrompt, standalone, platform, dismissed } = useInstall();
  const [ready, setReady] = useState(false);
  const [steps, setSteps] = useState(false);

  // Give people a moment with the site before asking.
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 6000);
    return () => clearTimeout(t);
  }, []);

  const phone = platform === "ios" || platform === "android";
  if (!ready || dismissed || standalone || !phone) return null;

  // Android: the real app is on Google Play, so offer that instead of a home-screen shortcut.
  if (platform === "android") {
    return (
      <div className="install-sheet" role="dialog" aria-label="Get the StatLine app">
        <button type="button" className="install-close" aria-label="Dismiss" onClick={dismissInstall}>
          ×
        </button>
        <div className="install-row">
          <span className="install-logo">
            <Logo size={44} />
          </span>
          <span className="install-text">
            <strong>Get the StatLine app</strong>
            <span>Live scoring alerts, home screen widgets and the card scanner. Free on Google Play.</span>
          </span>
        </div>
        <div className="install-actions">
          <button type="button" className="btn small ghost" onClick={dismissInstall}>
            Not now
          </button>
          <a className="btn small primary" href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={dismissInstall}>
            Open Google Play
          </a>
        </div>
      </div>
    );
  }

  const add = async () => {
    if (!(await promptInstall())) setSteps(true);
  };

  return (
    <div className="install-sheet" role="dialog" aria-label="Add StatLine to your home screen">
      <button type="button" className="install-close" aria-label="Dismiss" onClick={dismissInstall}>
        ×
      </button>
      <div className="install-row">
        <span className="install-logo">
          <Logo size={44} />
        </span>
        <span className="install-text">
          <strong>Put StatLine on your home screen</strong>
          <span>Opens full-screen like an app, one tap from your players.</span>
        </span>
      </div>
      {steps || (platform === "ios" && !canPrompt) ? (
        <p className="install-steps">{installSteps(platform)}</p>
      ) : null}
      <div className="install-actions">
        <button type="button" className="btn small ghost" onClick={dismissInstall}>
          Not now
        </button>
        {canPrompt || !(steps || platform === "ios") ? (
          <button type="button" className="btn small primary" onClick={add}>
            Add to home screen
          </button>
        ) : (
          <button type="button" className="btn small primary" onClick={dismissInstall}>
            Got it
          </button>
        )}
      </div>
    </div>
  );
}
