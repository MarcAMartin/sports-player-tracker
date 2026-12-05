"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AuthChallenge } from "@player-radar/shared";
import { useAuth } from "@player-radar/shared/react";
import { DemoReel } from "@/components/DemoReel";
import { Logo } from "@/components/Logo";
import { api } from "@/lib/api";

type Mode = "signin" | "signup" | "forgot";

/**
 * Two-step sign-in: email + password, then the 6-digit code we email.
 * Sign-up and password reset use the same emailed-code step.
 */
export function LoginView() {
  const { completeSignIn, continueAsGuest, status } = useAuth();
  const router = useRouter();
  const isGuest = status === "guest";
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<AuthChallenge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const gotChallenge = (c: AuthChallenge) => {
    setChallenge(c);
    setCode("");
    setCooldown(30);
    setTimeout(() => codeRef.current?.focus(), 50);
  };

  const submitCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (mode === "signin") gotChallenge(await api.auth.login({ email, password }));
      else if (mode === "signup") gotChallenge(await api.auth.signup({ name, email, password }));
      else gotChallenge(await api.auth.forgot(email));
    });
  };

  const submitCode = (value = code) =>
    run(async () => {
      if (!challenge) return;
      const session =
        challenge.purpose === "reset"
          ? await api.auth.reset({ challengeId: challenge.challengeId, code: value, password: newPassword })
          : await api.auth.verify({ challengeId: challenge.challengeId, code: value });
      await completeSignIn(session);
    });

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(undefined);
    setChallenge(null);
  };

  return (
    <div className="auth-page">
      <aside className="auth-hero">
        <HeroCopy />
        <DemoReel />
      </aside>

      <section className="auth-panel">
        <div className="brand">
          <Logo size={30} />
          <span className="brand-text">
            StatLine <span className="brand-sub">Sports Player Tracker</span>
          </span>
        </div>

        {!challenge ? (
          <form className="auth-form" onSubmit={submitCredentials}>
            <h1>{mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password"}</h1>
            <p className="muted">
              {mode === "forgot" ? "We'll email you a code to choose a new password." : "We'll email you a 6-digit code to confirm it's you."}
            </p>

            {mode === "signup" && (
              <label className="field">
                <span>Name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} />
              </label>
            )}
            <label className="field">
              <span>Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus />
            </label>
            {mode !== "forgot" && (
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  minLength={mode === "signup" ? 8 : undefined}
                  required
                />
                {mode === "signup" && <small className="muted">At least 8 characters</small>}
              </label>
            )}

            {error && <p className="form-error">{error}</p>}
            <button className="btn primary block" disabled={busy}>
              {busy ? "Please wait…" : mode === "signin" ? "Continue" : mode === "signup" ? "Create account" : "Email me a code"}
            </button>

            <div className="auth-links">
              {mode === "signin" ? (
                <>
                  <button type="button" className="link" onClick={() => switchMode("forgot")}>
                    Forgot password?
                  </button>
                  <span>
                    New here?{" "}
                    <button type="button" className="link" onClick={() => switchMode("signup")}>
                      Create an account
                    </button>
                  </span>
                </>
              ) : (
                <span>
                  {mode === "signup" ? "Already have an account? " : ""}
                  <button type="button" className="link" onClick={() => switchMode("signin")}>
                    {mode === "signup" ? "Sign in" : "← Back to sign in"}
                  </button>
                </span>
              )}
            </div>

            <div className="auth-divider">
              <span>or</span>
            </div>
            <button
              type="button"
              className="btn ghost block"
              onClick={async () => {
                if (!isGuest) await continueAsGuest();
                router.push("/tracker");
              }}
            >
              {isGuest ? "← Keep browsing as a guest" : "Browse without an account →"}
            </button>
            <p className="muted small center">
              {isGuest
                ? "Players you tracked as a guest move into your account when you sign in."
                : "Search and track players right away. Your list stays in this browser until you sign up."}
            </p>
          </form>
        ) : (
          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              submitCode();
            }}
          >
            <h1>Check your email</h1>
            <p className="muted">
              We sent a 6-digit code to <strong>{challenge.sentTo}</strong>. It expires in 10 minutes.
            </p>
            <label className="field">
              <span>Verification code</span>
              <input
                ref={codeRef}
                className="code-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="••••••"
                value={code}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(v);
                  // Auto-submit once all six digits are in (except reset, which also needs a password).
                  if (v.length === 6 && challenge.purpose !== "reset" && !busy) submitCode(v);
                }}
                required
              />
            </label>
            {challenge.purpose === "reset" && (
              <label className="field">
                <span>New password</span>
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
                <small className="muted">At least 8 characters</small>
              </label>
            )}
            {error && <p className="form-error">{error}</p>}
            <button className="btn primary block" disabled={busy || code.length !== 6}>
              {busy ? "Verifying…" : challenge.purpose === "reset" ? "Set new password" : "Verify & sign in"}
            </button>
            <div className="auth-links">
              <button
                type="button"
                className="link"
                disabled={cooldown > 0 || busy}
                onClick={() => run(async () => gotChallenge(await api.auth.resend(challenge.challengeId)))}
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
              </button>
              <button type="button" className="link" onClick={() => setChallenge(null)}>
                Use a different email
              </button>
            </div>
          </form>
        )}
        <div className="auth-demo-mobile">
          <HeroCopy compact />
          <DemoReel />
        </div>
      </section>
    </div>
  );
}

const HERO_LEAGUES = ["NBA", "WNBA", "NFL", "MLB", "NHL", "NCAA", "Soccer"];

/** The landing pitch, in the same design as the share card (app/opengraph-image.tsx). */
function HeroCopy({ compact }: { compact?: boolean }) {
  return (
    <div className={`hero-copy ${compact ? "compact" : ""}`}>
      {!compact && (
        <div className="hero-brand">
          <span className="hero-logo">
            <Logo size={64} />
          </span>
          <span>
            <strong>My StatLine</strong>
            <em>Modern Sports Player Tracker</em>
          </span>
        </div>
      )}
      <h2 className="hero-headline">
        Your players. <span className="accent">Every stat.</span> <span className="accent2">One feed.</span>
      </h2>
      <p className="hero-tagline">For Card Collectors, Fantasy Owners and Sports Fans</p>
      <p>Live scores, game logs, next games and season-vs-career radar charts for the athletes you follow.</p>
      <div className="hero-leagues">
        {HERO_LEAGUES.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
    </div>
  );
}
