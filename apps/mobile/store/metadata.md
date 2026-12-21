# StatLine: app store listing drafts

The text below matches App Store Connect as of Dec 10, 2026 (resubmission after the 4.1(a) Copycats rejection). The live App Review notes also cover AdMob and App Tracking Transparency.

## Identity

| | iOS | Android |
| --- | --- | --- |
| App name (store) | Statline: Your Sports Players (new App Store Connect app 6850375535, created 2026-12-21; the old "StatLine: Track Sports Players" record, 6843499858, is left unsubmitted) | StatLine |
| Subtitle (iOS) | Live Sports Stats & Fantasy | |
| Name on the home screen | StatLine | StatLine |
| Bundle ID / package | `com.mystatline.statline` (widget `com.mystatline.statline.widgets`, App Group still `group.com.mystatline.app`) | `com.mystatline.app` |
| Version | 1.0.0 (`expo.version`) | 1.0.0 |
| Build number | managed by EAS (`appVersionSource: remote`, auto-increment on production builds) | same (`versionCode`) |
| Devices | iPhone only (`supportsTablet: false`) | Phones (portrait) |
| Category | Sports | Sports |
| Age rating | 4+ (no gambling: betting lines are shown for information only, no wagering) | Everyone. Answer "No" to real-money gambling; the app only displays published odds. |

## Subtitle (iOS, max 30)

> Live Sports Stats & Fantasy

## Promotional text (iOS, max 170)

> Follow players, not teams: live stat lines and fantasy points for the athletes you pick, our own Trending score, alerts for big moments and season-vs-career charts.

## Short description (Google Play, max 80)

> Track your players: live box scores, fantasy points, injuries and game logs.

## Description (both stores)

No league, team or player names anywhere in the listing (App Review guideline 4.1(a)); the screenshots use made-up players and teams.

> Your players. Every stat. One feed.
>
> StatLine is a player tracker built around athletes, not teams. Pick the players you care about, in any sport, and StatLine follows every game they play: live stat lines, fantasy points, injuries, next games and more, all in one feed. It's made for fantasy players, card collectors and fans who follow individual athletes.
>
> PLAYER WATCH: YOUR PLAYERS, LIVE
> • Live games come first, with each player's stat line updating as they play
> • Live fantasy points in Standard, Half-PPR and PPR scoring
> • Then later today, tomorrow and recent games, so you always know what's next
> • Compact or full cards, remembered on your phone
>
> TRENDING: OUR OWN TREND SCORE
> • Ranks the best performances of the week in every sport
> • Weighs each player's week against their own season and the stakes of their games
> • Find breakout players before everyone else
>
> ALERTS FOR THE MOMENTS THAT MATTER
> • Game starting, scores, huge stat lines and close finishes, only for the players you track
> • Live Activities keep the score and fantasy points on your Lock Screen
> • Turn each alert type on or off
>
> PLAYER PROFILES
> • Season stats with rankings
> • A radar chart of this season against the player's own career
> • Last 10 games chart, full game log and upcoming games
>
> EVERY GAME, EVERY BOX SCORE
> • Every game on any day, with scores and the latest injury reports
> • Full box scores for both teams, with fantasy points per player
> • Track anyone straight from a box score with one tap
>
> YOUR WAY
> • Hide sports you don't follow and put your favorites first
> • Start right away as a guest, no account needed
> • Create a free account to keep your players on every device; delete it any time from Settings
>
> Stats and schedules come from public sports data. Betting lines are shown for information only; StatLine does not offer wagering. StatLine is an independent app and is not affiliated with or endorsed by any league, team or player.

## Keywords (iOS, max 100, comma-separated, no spaces)

> fantasy,box score,live scores,player tracker,stats,ppr,trending,alerts,stat line,card collectors

## URLs (placeholders on www.mystatline.com: these pages need to exist before review)

| | URL |
| --- | --- |
| Marketing | https://www.mystatline.com |
| Support | https://www.mystatline.com/support |
| Privacy policy | https://www.mystatline.com/privacy |
| Account deletion (Google Play asks for a web link) | https://www.mystatline.com/settings (Settings → Delete account), also available in the app |

## Screenshots

Made-up players and teams drawn in the app's UI (`store/art/screens.html`): no real team logos, league marks, player photos or names, so nothing in the listing belongs to a third party. Re-render everything with `node apps/mobile/scripts/make-store-art.mjs`.

1. Player Watch: "Follow players, not teams"
2. Trending: "Find who's hot before everyone else"
3. Alerts and Live Activities: "Never miss a big moment"
4. Profile radar: "Season vs career at a glance"
5. Box score: "Every game, every stat"
6. League settings and compact cards: "Built around what you follow"

Older notes:

- iOS: 6.9" (1320 × 2868, iPhone 17 Pro Max class) is required; 6.5" (1284 × 2778) optional. iPhone only, so no iPad set.
- Android: phone screenshots, 1080 × 1920 or larger (2–8), plus a 1024 × 500 feature graphic and a 512 × 512 icon (use `assets/images/icon.png` resized).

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

### 3.0.0: first App Store submission (Card Scanner)

StatLine has never been released. On 2026-12-20, 1.0.1 (build 38) was pulled from review, and the version became 2.0.0 (build 41), was submitted, then pulled again to ship as **3.0.0** with the team-chip fix on game pages. The listing below is already filled in App Store Connect; what is left:

1. Change the version in App Store Connect from 2.0.0 to **3.0.0**.
2. **What's New in This Version**:
   > New: Card Scanner. Point your camera at any sports card and StatLine reads the player's name right on your iPhone, then one tap tracks them. Keep scanning card after card. Can't scan one? Type the name instead. Find it on Tracker, or turn on Settings → Card Scanner in tab bar to give it its own tab. The card is read on your phone; pictures are never uploaded or saved.
3. **Screenshots**: add `screenshots/07-card-scanner.png` (6.9", 1320×2868) and `screenshots/medium-6.3/07-card-scanner.png` (6.3") after the six existing ones.
4. **Description**: add after "PLAYER PROFILES":
   > CARD SCANNER
   > • Point your camera at a sports card to find the player
   > • The name is read on your iPhone; the picture is never uploaded or saved
   > • One tap tracks them, and the camera stays ready for the next card
5. **Build**: 3.0.0 (42) or newer.
6. **App Review notes**: keep the current notes and add the Card Scanner line below.
7. **App Privacy**: no change (see the next section).

### Card Scanner: what to change in App Store Connect → App Privacy

How the scanner handles images: the camera preview runs on the phone; about once a second the app takes a 1080p still into its temporary folder, Apple Vision (`VNRecognizeTextRequest`, on-device) reads the text inside the card outline, and the file is deleted straight after (`modules/card-text/ios/CardTextModule.swift`, `deleteAfter`). No image is uploaded, saved to Photos, cached or sent to any third party. Only the name text that was read goes to `GET /api/search?q=…`, the same request as typing a name.

Under Apple's definitions, data processed only on the device and never sent off it is not "collected". So:

- **Photos or Videos: leave unchecked** (not collected). Nothing to add for camera images.
- **Search History**: unchanged from before. The scanner sends the name it read to the player search like typed text. The server doesn't store searches with an account or device; the API's request log (PM2) writes the URL with the query and no user or IP. If App Privacy currently says Search History isn't collected, it can stay that way.
- **No new data types, purposes or tracking.** The "Data Not Linked to You" and "Data Linked to You" sections stay as they are.
- Nothing changes in the Privacy Manifest (`ios.privacyManifests`): the camera is not a required-reason API, and no new data type is collected.
- Privacy policy (www.mystatline.com/privacy) now has a "Card Scanner" section saying this (updated December 20, 2026).
- Review notes: add "Card Scanner (Tracker → Card Scanner, or Settings → Card Scanner in tab bar): point the camera at any sports card; the name is read on device. Without a card, tap 'Can't scan it? Type a name'."

## Google Play "Data safety" answers

- Does your app collect or share user data? **Yes, collects; does not share.**
- Personal info → Email address, Name: collected, required for accounts (optional for the app: guests can skip), purpose App functionality and Account management.
- App activity → Other user-generated content (tracked players): collected, App functionality.
- Is data encrypted in transit? **Yes** (HTTPS only, https://api.mystatlineapi.com).
- Can users request deletion? **Yes**: in the app (Settings → Delete account) and on the website.

## Permissions

- **Notifications** (iOS): asked once on first launch with Apple's standard prompt. iOS has no usage-description string for notifications, so there's nothing to write in Info.plist; what push needs is the `aps-environment` entitlement (added by the `expo-notifications` plugin) and the Push Notifications capability on the App ID. Each alert type can be switched off in Settings → Notifications.
- **Camera** (iOS, from 2.0.0): asked the first time the Card Scanner opens. `NSCameraUsageDescription` (set by the `expo-camera` plugin in `app.json`): "StatLine uses the camera to scan a sports card and read the player's name, so you can find and track that player. The card is read on your iPhone; the picture is never uploaded or saved." No microphone permission (`microphonePermission: false`). Android blocks `CAMERA` in `app.json` until the Android scanner (ML Kit) lands.
- No other permissions: no location, contacts, photos or Face ID (the unused `NSFaceIDUsageDescription` from `expo-secure-store` is turned off with `faceIDPermission: false`). Android blocks storage, overlay and microphone permissions in `app.json`.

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
StatLine is a player tracker for fantasy players, sports-card collectors and fans who follow specific athletes rather than whole teams. It is not a league or team app and does not present itself as one: the store listing (name, icon, screenshots, header and text) uses only StatLine's own branding, and the screenshots show made-up players and teams. What sets it apart is our own work on top of public game data: a player-first live feed, live fantasy scoring, a proprietary Trending score that ranks each week's best performances against each player's own season, personalized alerts and Live Activities, and season-vs-career radar charts.

**2. How to access the main features.**
No login is needed for any feature. On the first screen tap "Browse without an account".
- Add Player tab: type any player's name and tap + to track. With nobody tracked, today's top games are listed below, and any player can be tracked from a game's box score.
- Player Watch tab: the tracked players' live games, later today and tomorrow, then recent games. Tap a row for the player's profile.
- Games tab: every game on any date by league. Tap one for the box score or match preview.
- Settings: notification switches per alert type, account, privacy and support links.
- Notifications: the app asks once on first launch; alerts arrive when a tracked player's game is about to start, they score, they have a big stat line, the game is close, or it ends.
Optional account (keeps the list on every device): email + password, confirmed with a 6-digit code sent by email. Demo account: review@mystatline.com, with the password and fixed code from the review notes above (no email is needed). No sample files are needed.

**3. External services.**
- Public sports data feeds (ESPN's public feeds and MLB's public Stats API): scores, stats, schedules, injuries and rosters, fetched by our server; no personal data is sent to them. Our trend score, fantasy scoring and alert logic are our own.
- Apple Push Notification service: delivers alerts.
- Resend: sends the sign-in and password-reset codes by email.
- Our own API (api.mystatlineapi.com, behind Cloudflare) with a MySQL database for accounts, tracked lists and push tokens; the website runs on Vercel.
No third-party sign-in, payments, ads, analytics or AI services.

**4. Regional differences.**
None. The app works the same in every region: the same leagues, data and features everywhere. Game times are shown in the phone's local time zone.

**5. Regulated industry / third-party material.**
Not a regulated industry. Betting lines (spreads and over/unders) are displayed for information only: there is no wagering, no deposits, no links to sportsbooks, and no real-money gaming. Scores and statistics are publicly available factual data. StatLine is an independent app, not affiliated with or endorsed by any league, team, player or data provider; the store listing contains no third-party names, logos or likenesses.

**6. In-App Purchase.**
None. The app is free with no in-app purchases or subscriptions.
