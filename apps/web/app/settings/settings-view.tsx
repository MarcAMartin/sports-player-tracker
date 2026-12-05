"use client";

import { useState } from "react";
import { useAsync, useAuth, useWatchlist } from "@player-radar/shared/react";
import { API_URL, api } from "@/lib/api";

export function SettingsView() {
  const { user, setUser, signOut } = useAuth();
  const { entries } = useWatchlist();
  const [name, setName] = useState(user?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const health = useAsync(() => api.health(), []);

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

      <section className="card settings">
        <h2 className="section-title">Server</h2>
        <dl className="kv">
          <div>
            <dt>API address</dt>
            <dd>
              <code>{API_URL}</code>
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              {health.loading ? (
                "Checking…"
              ) : health.error ? (
                <span className="loss-text">Offline: {health.error.message}</span>
              ) : (
                <span className="win-text">● Connected (v{health.data?.version})</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Code delivery</dt>
            <dd>{health.data ? (health.data.email === "smtp" ? "Email (SMTP)" : "Server console (SMTP not set up)") : "—"}</dd>
          </div>
        </dl>
        <button className="btn ghost" onClick={health.reload}>
          Test connection
        </button>
      </section>

      <section className="card settings">
        <h2 className="section-title">About</h2>
        <p className="muted small">
          Player Radar runs on your own server. Stats, schedules and headlines come from ESPN&apos;s public data feeds and refresh every few minutes.
        </p>
      </section>
    </>
  );
}
