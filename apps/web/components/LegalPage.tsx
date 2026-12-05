import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./Logo";

export const CONTACT_EMAIL = "marc@mickerstudios.com";

/** Public text pages (privacy policy, support): readable without signing in. */
export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <div className="legal">
      <header className="legal-head">
        <Link href="/" className="brand">
          <Logo size={30} />
          <span className="brand-text">
            StatLine <span className="brand-sub">Sports Player Tracker</span>
          </span>
        </Link>
      </header>
      <main className="legal-body">
        <h1>{title}</h1>
        {updated && <p className="muted small">Last updated {updated}</p>}
        {children}
      </main>
      <footer className="legal-foot muted small">
        <Link href="/privacy">Privacy policy</Link> · <Link href="/support">Support</Link> · © 2026 The Micker Studios LLC
      </footer>
    </div>
  );
}
