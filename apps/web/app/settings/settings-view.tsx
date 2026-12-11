"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth, useWatchlist } from "@player-radar/shared/react";
import { api } from "@/lib/api";
import { setTheme } from "@/lib/theme";
import { clearSiteData } from "@/lib/wipe";
import { setFoldOpen, useFoldOpen } from "@/lib/use-fold";
import { HIDE_GAMES } from "@/components/Nav";
import { useTheme } from "@/lib/use-theme";
import { installSteps, promptInstall, useInstall } from "@/lib/install";
import { notificationsSupported, setAlertsEnabled, useAlertsEnabled } from "@/lib/alerts";

export function SettingsView() {
  const { user, status, setUser, signOut } = useAuth();
  const hideGames = useFoldOpen(HIDE_GAMES);
  const { entries } = useWatchlist();
  const guest = status === "guest";
  const [name, setName] = useState(user?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const theme = useTheme();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(undefined);
    try {
      setUser(await api.auth.updateMe({ name }));
      setMessage("Saved");
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="page-head">
        <h1>Settings</h1>
      </section>

      {guest ? (
        <section className="card settings">
          <h2 className="section-title">Account</h2>
          <p className="muted">
            You&apos;re browsing as a guest. The {entries.length || ""} player{entries.length === 1 ? "" : "s"} you track{" "}
            {entries.length === 1 ? "is" : "are"} saved in this browser only. Create a free account to keep them on every device. They&apos;ll
            move over automatically.
          </p>
          <div className="form-row">
            <Link href="/login" className="btn primary">
              Create account or sign in
            </Link>
            <button className="btn ghost" onClick={() => signOut()}>
              Leave guest mode
            </button>
          </div>
        </section>
      ) : (
        <section className="card settings">
          <h2 className="section-title">Account</h2>
          <form className="form-row" onSubmit={save}>
            <label className="field">
              <span>Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </label>
            <button className="btn" disabled={saving || !name.trim() || name === user?.name}>
              {saving ? "Saving…" : "Save"}
            </button>
            {message && <span className="muted small">{message}</span>}
          </form>
          <dl className="kv">
            <div>
              <dt>Email</dt>
              <dd>{user?.email}</dd>
            </div>
            <div>
              <dt>Sign-in</dt>
              <dd>Password + emailed 6-digit code</dd>
            </div>
            <div>
              <dt>Member since</dt>
              <dd>{user ? new Date(user.createdAt).toLocaleDateString() : ""}</dd>
            </div>
            <div>
              <dt>Players tracked</dt>
              <dd>{entries.length}</dd>
            </div>
          </dl>
          <button className="btn danger" onClick={() => signOut()}>
            Sign out
          </button>
        </section>
      )}

      <section className="card settings">
        <h2 className="section-title">Player Focus</h2>
        <p className="muted small">Keep StatLine about the players you track. Turn the Games tab off to hide every other game.</p>
        <p className="small">
          <strong>Disable Games tab</strong> <span className="muted">· hides every game by day, with scores, schedules and standings.</span>
        </p>
        <div className="seg theme-picker" role="group" aria-label="Disable Games tab">
          <button type="button" className={!hideGames ? "active" : ""} aria-pressed={!hideGames} onClick={() => setFoldOpen(HIDE_GAMES, false)}>
            Off
          </button>
          <button type="button" className={hideGames ? "active" : ""} aria-pressed={hideGames} onClick={() => setFoldOpen(HIDE_GAMES, true)}>
            On
          </button>
        </div>
        <p className="muted small">Saved in this browser.</p>
      </section>

      <section className="card settings">
        <h2 className="section-title">Appearance</h2>
        <div className="seg theme-picker" role="group" aria-label="Theme">
          {(["dark", "light"] as const).map((t) => (
            <button key={t} type="button" className={theme === t ? "active" : ""} aria-pressed={theme === t} onClick={() => setTheme(t)}>
              {t === "dark" ? "Dark" : "Light"}
            </button>
          ))}
        </div>
        <p className="muted small">Saved in this browser. Dark is the default.</p>
      </section>


      <AlertsSettings />

      <InstallSettings />

      {!guest && <DeleteAccount />}

      <section className="card settings">
        <h2 className="section-title">About</h2>
        <p className="muted small">
          Player stats, game logs and schedules come from ESPN&apos;s public data feeds and refresh every few minutes.
        </p>
      </section>
    </>
  );
}

/** Scoring alerts: on/off, plus what the browser allows. */
function AlertsSettings() {
  const on = useAlertsEnabled();
  const [perm, setPerm] = useState<NotificationPermission | "unsupported" | null>(null);
  const toggle = async (next: boolean) => setPerm(await setAlertsEnabled(next));
  const current = perm ?? (typeof window !== "undefined" && notificationsSupported() ? Notification.permission : null);
  return (
    <section className="card settings">
      <h2 className="section-title">Scoring alerts</h2>
      <div className="seg theme-picker" role="group" aria-label="Scoring alerts">
        <button type="button" className={!on ? "active" : ""} aria-pressed={!on} onClick={() => toggle(false)}>
          Off
        </button>
        <button type="button" className={on ? "active" : ""} aria-pressed={on} onClick={() => toggle(true)}>
          On
        </button>
      </div>
      <p className="muted small">
        Get an alert when a player you track scores (touchdowns, home runs, goals, big stat lines), when their games start, get close or
        end, and when a team you follow starts a game. Alerts arrive even when StatLine is closed, in browsers that support web push
        (on iPhone, add StatLine to your home screen first).
      </p>
      {on && current === "denied" && (
        <p className="small warn-text">Notifications are blocked for this site in your browser settings, so alerts will only show inside StatLine.</p>
      )}
      {on && current === "unsupported" && (
        <p className="small warn-text">This browser can&apos;t show notifications. On iPhone, add StatLine to your home screen first. Alerts still show inside StatLine.</p>
      )}
    </section>
  );
}

/** Add StatLine to the home screen: the browser's install dialog, or steps where there isn't one. */
function InstallSettings() {
  const { canPrompt, standalone, platform } = useInstall();
  const [steps, setSteps] = useState(false);
  return (
    <section className="card settings">
      <h2 className="section-title">Home screen app</h2>
      {standalone ? (
        <p className="muted small">You&apos;re using StatLine from your home screen. ✓</p>
      ) : (
        <>
          <button type="button" className="btn primary" style={{ alignSelf: "flex-start" }} onClick={async () => setSteps(!(await promptInstall()))}>
            Add StatLine to home screen
          </button>
          {(steps || (platform === "ios" && !canPrompt)) && <p className="small">{installSteps(platform)}</p>}
          <p className="muted small">Adds a StatLine icon that opens full-screen like an app. On iPhone it&apos;s also needed for scoring alerts.</p>
        </>
      )}
    </section>
  );
}

/** Permanently deletes the account after the password is re-entered. */
function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api.auth.deleteAccount(password);
      // The server already ended every session. Wipe this browser and reload so nothing stays in memory.
      await clearSiteData();
      window.location.replace("/login");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <section className="card settings danger-zone">
      <h2 className="section-title">Delete account</h2>
      {!open ? (
        <>
          <p className="muted small">Permanently delete your StatLine account and the players you track. This can&apos;t be undone.</p>
          <button type="button" className="btn danger" onClick={() => setOpen(true)}>
            Delete account…
          </button>
        </>
      ) : (
        <form className="delete-form" onSubmit={submit}>
          <p className="small warn-text">
            This permanently deletes your account, your tracked players and every signed-in session. It can&apos;t be undone.
          </p>
          <label className="field">
            <span>Enter your password to confirm</span>
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
          </label>
          {error && <p className="small error-text">{error}</p>}
          <div className="form-row">
            <button type="submit" className="btn danger" disabled={busy || !password}>
              {busy ? "Deleting…" : "Permanently delete my account"}
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setOpen(false);
                setPassword("");
                setError(undefined);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
