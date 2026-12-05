"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth, useWatchlist } from "@player-radar/shared/react";
import { api } from "@/lib/api";
import { setTheme } from "@/lib/theme";
import { useTheme } from "@/lib/use-theme";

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

      <section className="card settings">
        <h2 className="section-title">About</h2>
        <p className="muted small">
          Player stats, game logs and schedules come from ESPN&apos;s public data feeds and refresh every few minutes.
        </p>
      </section>
    </>
  );
}
