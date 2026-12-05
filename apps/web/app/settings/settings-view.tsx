"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth, useWatchlist } from "@player-radar/shared/react";
import { api } from "@/lib/api";
import { setTheme } from "@/lib/theme";
import { useTheme } from "@/lib/use-theme";
import { notificationsSupported, setAlertsEnabled, useAlertsEnabled } from "@/lib/alerts";

export function SettingsView() {
  const { user, status, setUser, signOut } = useAuth();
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
        Get an alert when a player you track scores: touchdowns, home runs, goals, and 20, 30 and 40-point games. Alerts come while
        StatLine is open in a tab or as an app on your home screen.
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
