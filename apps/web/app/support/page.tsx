import Link from "next/link";
import { CONTACT_EMAIL, LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Support" };

export default function SupportPage() {
  return (
    <LegalPage title="Support">
      <p>
        Questions, a bug, or a player or league you&apos;d like to see? Email{" "}
        <a href={`mailto:${CONTACT_EMAIL}?subject=StatLine%20support`}>{CONTACT_EMAIL}</a> and we&apos;ll get back to
        you, usually within a couple of days. Telling us your device and app version (Settings shows it) helps.
      </p>

      <h2>Common questions</h2>

      <h3>Do I need an account?</h3>
      <p>
        No. Choose &ldquo;Browse without an account&rdquo; and your tracked players are saved on that device. Create a
        free account to keep the same list on your phone and on mystatline.com; players you tracked as a guest move into
        your account when you sign in.
      </p>

      <h3>I didn&apos;t get my sign-in code</h3>
      <p>
        Codes come from no-reply@mystatline.com and expire after 10 minutes. Check your spam or promotions folder,
        make sure the email address is spelled right, then ask for a new code. Still nothing? Email us.
      </p>

      <h3>I forgot my password</h3>
      <p>On the sign-in screen tap &ldquo;Forgot password?&rdquo;, enter your email, and use the code we send to choose a new one.</p>

      <h3>How often do stats update?</h3>
      <p>
        During live games, every 20 to 30 seconds; otherwise every couple of minutes, and whenever you come back to the
        app. Stats come from public sports data feeds, so a play can take a moment to show up.
      </p>

      <h3>Which leagues are covered?</h3>
      <p>NBA, WNBA, NFL, MLB, NHL, Double-A baseball, NCAA football, basketball and baseball, the Premier League and MLS.</p>

      <h3>How do I delete my account?</h3>
      <p>
        Settings → Delete account, in the app or on <Link href="/settings">mystatline.com/settings</Link>, then confirm
        with your password. Your account and tracked players are removed right away. See the{" "}
        <Link href="/privacy">privacy policy</Link> for details.
      </p>

      <h3>Can I bet in StatLine?</h3>
      <p>No. Betting lines are shown for information only.</p>
    </LegalPage>
  );
}
