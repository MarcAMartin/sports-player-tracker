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

Guests: the tracked list stays on the device and is only sent to the server to load stats; nothing is stored on the server for guests.

These answers match `ios.privacyManifests` in `app.json` (email, name, other user content; no tracking).

## Google Play "Data safety" answers

- Does your app collect or share user data? **Yes, collects; does not share.**
- Personal info → Email address, Name: collected, required for accounts (optional for the app: guests can skip), purpose App functionality and Account management.
- App activity → Other user-generated content (tracked players): collected, App functionality.
- Is data encrypted in transit? **Yes** (HTTPS only, https://api.mystatlineapi.com).
- Can users request deletion? **Yes**: in the app (Settings → Delete account) and on the website.

## Permissions

None. The app asks for no runtime permissions (no notifications, location, camera, contacts or photos), so there are no iOS usage-description strings. Android blocks storage, overlay and microphone permissions in `app.json`.
If scoring-alert push notifications are added later: add `expo-notifications`, use `assets/images/notification-icon.png` as its Android icon, and update both privacy forms.

## Review notes (paste into App Review information)

> StatLine can be used without an account: tap "Browse without an account" on the first screen. To test sign-in, use the demo account below (the 6-digit code is emailed; for review, the code for this account is printed in our server logs, contact us at the support URL if you need one).
> Demo account: REPLACE_WITH_DEMO_EMAIL / REPLACE_WITH_DEMO_PASSWORD

Apple requires a working demo login for apps with accounts. Because sign-in needs an emailed code, create a review account whose inbox you can watch during review, or add a server-side review bypass before submitting.
