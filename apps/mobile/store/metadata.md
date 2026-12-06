# StatLine: app store listing drafts

Everything here is a draft for you to paste into App Store Connect and Google Play Console.
Nothing has been submitted.

## Identity

| | iOS | Android |
| --- | --- | --- |
| App name (store) | StatLine: Track Sports Players | StatLine |
| Name on the home screen | StatLine | StatLine |
| Bundle ID / package | `com.mystatline.app` (confirmed) | `com.mystatline.app` |
| Version | 1.0.0 (`expo.version`) | 1.0.0 |
| Build number | managed by EAS (`appVersionSource: remote`, auto-increment on production builds) | same (`versionCode`) |
| Devices | iPhone only (`supportsTablet: false`) | Phones (portrait) |
| Category | Sports | Sports |
| Age rating | 4+ (no gambling: betting lines are shown for information only, no wagering) | Everyone. Answer "No" to real-money gambling; the app only displays published odds. |

## Subtitle (iOS, max 30)

> Live stats for your players

## Promotional text (iOS, max 170)

> Live box scores and fantasy points for the athletes you follow, every game across the NBA, NFL, MLB, NHL, WNBA, college and soccer, with injuries and betting lines.

## Short description (Google Play, max 80)

> Track your players: live box scores, fantasy points, injuries and game logs.

## Description (both stores)

> StatLine is the fastest way to follow the athletes you care about.
>
> Track any player in the NBA, NFL, MLB, NHL, WNBA, NCAA football and basketball, the Premier League and MLS. Player Watch puts their live games first, with the box-score line updating every 20 seconds and live fantasy points for football (Standard, Half-PPR and PPR).
>
> • Player Watch: live games first, then later today, tomorrow and recent games with each player's stat line
> • Games: every game on any day, by league, with scores, TV, betting lines and the latest injury reports
> • Box scores and match previews: full stats for both teams, win chances, season leaders, injuries and rosters; track anyone with one tap
> • Player profiles: season highlights, a season-vs-career radar chart, game logs and the next games with lines
> • Compact or full cards, remembered on your phone
> • Use it as a guest, or create a free account (email + password + emailed code) to keep your players on every device
>
> For card collectors, fantasy owners and sports fans. Betting lines are shown for information only. StatLine is not affiliated with any league or team.

## Keywords (iOS, max 100, comma-separated, no spaces)

> fantasy,box score,live scores,player tracker,stats,nba,nfl,mlb,nhl,wnba,ppr,injuries,odds,ncaa

## URLs (placeholders on www.mystatline.com: these pages need to exist before review)

| | URL |
| --- | --- |
| Marketing | https://www.mystatline.com |
| Support | https://www.mystatline.com/support |
| Privacy policy | https://www.mystatline.com/privacy |
| Account deletion (Google Play asks for a web link) | https://www.mystatline.com/settings (Settings → Delete account), also available in the app |

## Screenshots checklist

Take them in the simulator/emulator with real data (a live NFL Sunday or NBA night looks best).

- iOS: 6.9" (1320 × 2868, iPhone 17 Pro Max class) is required; 6.5" (1284 × 2778) optional. iPhone only, so no iPad set.
- Android: phone screenshots, 1080 × 1920 or larger (2–8), plus a 1024 × 500 feature graphic and a 512 × 512 icon (use `assets/images/icon.png` resized).

Suggested set (same order on both stores):
1. Player Watch with a live game and fantasy points ("Your players, live")
2. Games tab with the date strip, league chips and a live score ("Every game, every league")
3. A football box score with the fantasy points table ("Live fantasy points")
4. Match preview: win chance, leaders, injuries ("Know before kickoff")
5. Player profile with the radar chart ("Season vs career")
6. Tracker with search open ("Track anyone in seconds")

## Privacy: App Store "App Privacy" answers

Data collection: **Yes**. Tracking: **No** (no ads, no analytics SDKs, no data shared with data brokers).

| Data type | Collected | Linked to user | Used for tracking | Purpose |
| --- | --- | --- | --- | --- |
| Contact info → Email address | Yes (accounts only) | Yes | No | App functionality (sign-in, sign-in codes) |
| Contact info → Name | Yes (accounts only) | Yes | No | App functionality |
| User content → Other user content (the list of players you track) | Yes (accounts only) | Yes | No | App functionality |
| Identifiers, location, usage data, diagnostics, purchases | No | | | |

Guests: the tracked list stays on the device and is only sent to the server to load stats. If a guest allows notifications, the server keeps that list with the device's push token so it can send alerts (still covered by "Other user content"). Apple doesn't count an APNs push token as a "Device ID", so no identifier is declared.

These answers match `ios.privacyManifests` in `app.json` (email, name, other user content; no tracking).

## Google Play "Data safety" answers

- Does your app collect or share user data? **Yes, collects; does not share.**
- Personal info → Email address, Name: collected, required for accounts (optional for the app: guests can skip), purpose App functionality and Account management.
- App activity → Other user-generated content (tracked players): collected, App functionality.
- Is data encrypted in transit? **Yes** (HTTPS only, https://api.mystatlineapi.com).
- Can users request deletion? **Yes**: in the app (Settings → Delete account) and on the website.

## Permissions

- **Notifications** (iOS): asked once on first launch with Apple's standard prompt. iOS has no usage-description string for notifications, so there's nothing to write in Info.plist; what push needs is the `aps-environment` entitlement (added by the `expo-notifications` plugin) and the Push Notifications capability on the App ID. Each alert type can be switched off in Settings → Notifications.
- No other permissions: no location, camera, contacts, photos or Face ID (the unused `NSFaceIDUsageDescription` from `expo-secure-store` is turned off with `faceIDPermission: false`). Android blocks storage, overlay and microphone permissions in `app.json`.

## Review notes (paste into App Review information)

> StatLine can be used without an account: tap "Browse without an account" on the first screen. To test sign-in, use the demo account below. After the password, the app asks for a 6-digit code; for this demo account the code is fixed (no email is sent).
> Demo account: review@mystatline.com / YOUR_REVIEW_PASSWORD
> Verification code: YOUR_REVIEW_CODE

The review account: `REVIEW_EMAIL` / `REVIEW_CODE` in `apps/server/.env` make the server accept that fixed code for sign-in and sign-up of that one email and skip the email (password resets are still emailed). Set up once:
1. Read the code: `grep REVIEW_CODE apps/server/.env`.
2. In the app: Create an account with name "App Review", email review@mystatline.com and a password you choose; enter the code from step 1.
3. Put the password and code into the note above in App Store Connect.

## App Review questionnaire (App Store Connect → App Review Information → Notes)

**1. Purpose and audience.**
StatLine is a sports player tracker for fantasy players, sports-card collectors and fans who follow specific athletes rather than whole teams. Following a handful of players across leagues normally means checking several apps and box scores; StatLine puts the players you pick in one feed: their live games first with the box-score line updating as they play, live fantasy points for football, then their upcoming games, recent game logs, injuries and a season-vs-career chart. It covers the NBA, WNBA, NFL, MLB, NHL, NCAA football and basketball, the Premier League and MLS.

**2. How to access the main features.**
No login is needed for any feature. On the first screen tap "Browse without an account".
- Add Player tab: type a name (e.g. "LeBron", "Mahomes") and tap + to track. With nobody tracked, today's top games are listed below, and any player can be tracked from a game's box score.
- Player Watch tab: the tracked players' live games, later today and tomorrow, then recent games. Tap a row for the player's profile.
- Games tab: every game on any date by league. Tap one for the box score or match preview.
- Settings: notification switches per alert type, account, privacy and support links.
- Notifications: the app asks once on first launch; alerts arrive when a tracked player's game is about to start, they score, they have a big stat line, the game is close, or it ends.
Optional account (keeps the list on every device): email + password, confirmed with a 6-digit code sent by email. Demo account: review@mystatline.com, with the password and fixed code from the review notes above (no email is needed). No sample files are needed.

**3. External services.**
- ESPN public data feeds: scores, stats, schedules, injuries, rosters, betting lines, player photos and team logos (fetched by our server; no personal data is sent to ESPN).
- Apple Push Notification service: delivers alerts.
- Resend: sends the sign-in and password-reset codes by email.
- Our own API (api.mystatlineapi.com, behind Cloudflare) with a MySQL database for accounts, tracked lists and push tokens; the website runs on Vercel.
No third-party sign-in, payments, ads, analytics or AI services.

**4. Regional differences.**
None. The app works the same in every region: the same leagues, data and features everywhere. Game times are shown in the phone's local time zone.

**5. Regulated industry / third-party material.**
Not a regulated industry. Betting lines (spreads and over/unders) are displayed for information only: there is no wagering, no deposits, no links to sportsbooks, and no real-money gaming. Scores and statistics are factual data from ESPN's publicly available feeds; player photos and team logos are shown only to identify players and teams, and StatLine is not affiliated with or endorsed by any league, team or ESPN.

**6. In-App Purchase.**
None. The app is free with no in-app purchases or subscriptions.
