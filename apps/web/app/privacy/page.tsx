import { CONTACT_EMAIL, LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 20, 2026">
      <p>
        StatLine (the website at mystatline.com and the StatLine apps for iPhone and Android) is made by The Micker
        Studios LLC (&ldquo;we&rdquo;). This policy explains what we collect, why, and the choices you have.
      </p>

      <h2>The short version</h2>
      <ul>
        <li>You can use StatLine without an account. Guests&apos; tracked players stay on their own device (unless you turn on alerts; see below).</li>
        <li>With a free account we store your name, email address, password (hashed) and the players you track, so your list follows you to every device.</li>
        <li>Game, player and team pages each show one sponsored ad: from Google AdMob in the iPhone app and Google AdSense on the website. The app only tracks you for ads if you allow it when iOS asks.</li>
        <li>We never sell your account data, and your name and email are never shared with advertisers.</li>
        <li>You can delete your account and everything in it at any time, in the app or on the website.</li>
        <li>The Card Scanner reads a sports card on your phone. Camera pictures are never uploaded or saved.</li>
      </ul>

      <h2>What we collect</h2>
      <h3>Without an account (guest)</h3>
      <p>
        The players you track are saved on your device only. To show their stats, your device sends that list of
        players to our server with each request; we use it to answer the request and don&apos;t store it.
      </p>
      <h3>Notifications (iPhone app, optional)</h3>
      <p>
        If you allow notifications, we store your device&apos;s push token (a random address Apple gives the app for
        delivering alerts), which alert types you&apos;ve switched on and, for guests, the list of players you track,
        so our server knows which games to watch for you. Signed-in devices are linked to your account. Turning
        notifications off in iOS Settings stops alerts; signing out or deleting your account removes the token.
      </p>
      <h3>Card Scanner (iPhone app, optional)</h3>
      <p>
        The Card Scanner uses your camera to read the player&apos;s name printed on a sports card. Your phone reads
        the text itself, using Apple&apos;s on-device text recognition, and only inside the card outline on screen.
        Each picture is deleted as soon as it has been read: pictures are never uploaded to us or anyone else, and
        never saved to your photos or our servers. The only thing that leaves your phone is the name it read, which
        is sent to our player search just like a name you type. The camera is only on while the scanner is open, and
        you can turn camera access off any time in iOS Settings → StatLine.
      </p>
      <h3>With an account</h3>
      <ul>
        <li><strong>Name and email address</strong>, to identify your account and send you sign-in and password-reset codes.</li>
        <li><strong>Password</strong>, stored only as a one-way hash; we can&apos;t see it.</li>
        <li><strong>Sign-in sessions</strong>: a random token for each device you sign in on, so you stay signed in.</li>
        <li><strong>Your tracked players</strong> (player, team and when you added them).</li>
      </ul>
      <p>
        We don&apos;t collect your location, contacts, photos, camera pictures or payment details. The app asks for
        notifications (to send the alerts you choose), the camera (only for the Card Scanner, above) and, on iPhone,
        whether it may track you for ads (see below).
      </p>
      <h3>Ads in the iPhone app</h3>
      <p>
        Game pages in the iPhone app show a sponsored ad from Google AdMob. To choose and measure that ad, Google&apos;s
        ad software collects information from your device: an approximate location worked out from your IP address,
        which ads you see and tap, diagnostics about how the ads load, and the game page you&apos;re on. If you tap
        <strong> Allow</strong> when iOS asks whether StatLine may track you, it also receives your device&apos;s
        advertising ID (IDFA) and may show you personalized ads; if you don&apos;t, ads aren&apos;t personalized. You
        can change this any time in iOS Settings → Privacy &amp; Security → Tracking. We don&apos;t send Google your
        name, email or account. Google&apos;s use of this data is covered by its own policy at
        policies.google.com/technologies/ads.
      </p>
      <h3>Ads on the website</h3>
      <p>
        Game, player and team pages on mystatline.com show an ad from Google AdSense. Google and its partners use cookies and similar
        technology to serve and measure ads, which can include ads based on your visits to this and other websites.
        You can turn off personalized ads at adssettings.google.com, and where the law requires it (for example in
        the EEA, UK and Switzerland) you&apos;ll be asked for consent first. We don&apos;t send Google your name,
        email or account.
      </p>

      <h2>How we use it</h2>
      <p>
        To run StatLine: signing you in, emailing your sign-in codes, keeping your tracked players in sync and
        showing their stats. Your account data isn&apos;t used for advertising or profiling. The only advertising use
        is the sponsored ad on game pages, described above.
      </p>

      <h2>Who else handles it</h2>
      <ul>
        <li><strong>Email delivery</strong>: sign-in and reset codes are sent through our email provider (Resend).</li>
        <li><strong>Ads</strong>: Google AdMob (iPhone app) and Google AdSense (website) receive the device and ad information described above.</li>
        <li><strong>Push delivery</strong>: alerts go through Apple Push Notification service, which receives the push token and the alert text.</li>
        <li><strong>Hosting</strong>: the website is served by Vercel and our API runs behind Cloudflare, which pass requests through to us.</li>
        <li>
          <strong>Sports data</strong>: scores, stats, schedules and odds come from third-party public sports data feeds. Our
          server fetches them; your personal information is not sent to them. The app and site show no player photos or team logos.
        </li>
      </ul>
      <p>We don&apos;t sell or rent your personal information, and we don&apos;t share it with anyone else, except if the law requires it.</p>

      <h2>On your device</h2>
      <p>
        The website stores your sign-in token, your guest list and display preferences in your browser&apos;s local
        storage. The apps keep your sign-in token in the iOS Keychain or Android Keystore, and your guest list and
        preferences in app storage. On the website, Google AdSense sets advertising cookies on game, player and team pages (see above); StatLine itself doesn&apos;t use tracking cookies.
      </p>

      <h2 id="delete-account">Keeping it and deleting it</h2>
      <p>
        We keep your account data until you delete your account. Go to <strong>Settings → Delete account</strong> in
        the app or on mystatline.com/settings and confirm with your password: your account, tracked players and every
        signed-in session are deleted from our servers right away. You can also email us to ask for a copy of your
        data, a correction, or deletion.
      </p>

      <h2>Security</h2>
      <p>
        All traffic is encrypted with HTTPS, passwords are hashed, and new devices need a code sent to your email.
        No system is perfectly secure, but we work to protect your information.
      </p>

      <h2>Children</h2>
      <p>StatLine isn&apos;t directed at children under 13, and we don&apos;t knowingly collect their personal information.</p>

      <h2>Betting lines</h2>
      <p>StatLine shows published betting lines for information only. It doesn&apos;t take bets or link to sportsbooks.</p>

      <h2>Changes</h2>
      <p>If we change this policy we&apos;ll update the date above, and for significant changes we&apos;ll let you know in the app or by email.</p>

      <h2>Contact</h2>
      <p>
        The Micker Studios LLC · <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </LegalPage>
  );
}
