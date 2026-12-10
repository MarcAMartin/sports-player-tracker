# 📡 StatLine - Player Tracker

Track your favorite athletes across the NBA, WNBA, NFL, MLB, Double-A, NHL, college (football, basketball, baseball) and soccer leagues: season stats, a "season vs career" radar chart, recent game logs and upcoming games.

The website has the same three views on desktop and on phones:

- **Games**: **Live now** (box score refreshes every 30s while a tracked player is in a game), **Earlier today**, **Later today**, **Tomorrow** (upcoming games run to the end of tomorrow in your browser's time zone; finished games are the last 18 hours), each card with the game total, over/under, spread and moneyline (DraftKings lines via ESPN), then one card per player with **Previous** / **Upcoming** tabs: past games with their closing lines (total vs O/U, who covered) and the next 10 scheduled games with current lines once books post them. Filter to certain leagues and/or pick specific players to follow (remembered per browser). Tap any game for its **box score**: line score plus both teams' full player stats, refreshing live during games.
- **League settings**: the cog next to "Games – Find Players To Track" hides leagues you don't follow (at least one stays on); remembered per browser / per phone.
- **Browse without an account**: guests can search and track players right away; the list stays in that browser and moves into the account on sign-up / sign-in.
- **Tracker**: search-as-you-type to add players, plus a card per tracked player. Injured players stand out: red for Out / Doubtful / IR, yellow for Questionable / Day-To-Day, with the injury, expected return and latest note. With a long list, filter by name/team/position, pick several leagues at once, and sort by recently added, name or league.
- **Settings**: your account, server connection status, sign out.

On desktop the views are in a left sidebar; on phones they're in a bottom tab bar, and the site can be added to the home screen to open full-screen like an app. Sign-in is email + password, then a 6-digit code emailed to you (two-factor).

| Path | What it is | Runs on |
| --- | --- | --- |
| `apps/server` | Node.js + Express API. Pulls **free, keyless public ESPN data**, caches it, and stores accounts and watchlists. | Your Mac mini |
| `apps/web` | Next.js (React) website, designed for desktop and phone browsers | Your Mac mini, or Vercel |
| `packages/shared` | Types, API client, radar math and React hooks | — |

```
 Desktop / phone browser ──► Website (Next.js) ──/api/*──► StatLine API (Mac mini :4000) ──► ESPN
                                                              └─ data/ (accounts, watchlists)
```

The browser only ever talks to the website. The website forwards `/api/*` to the API server, so phones don't need to know the Mac mini's address and there are no cross-site (CORS) problems.

---

## 1. Run it locally

Requires Node.js 20+ (`node -v`).

```bash
git clone https://github.com/MarcAMartin/sports-player-tracker.git
cd sports-player-tracker
npm install
```

Start the API and the website together:

```bash
npm run dev
```

- Website: http://localhost:3000. Click **Create an account**.
- API: http://localhost:4000 (http://localhost:4000/api/health should say `"ok": true`).

**Where's my code?** Until you set up email (below), the 6-digit sign-in code is printed in the terminal running the server, in a box like this:

```
┌──────────────────────────────────────────────┐
│  📧 SIGNUP code for you@example.com
│     482913
```

### Open it on your phone

With `npm run dev` running on the Mac mini, open `http://<mac-mini-ip>:3000` in Safari or Chrome on a phone on the same Wi-Fi. The server prints the address on startup ("On your network: http://192.168.x.x:4000"; use the same IP with port **3000**). If macOS asks whether to allow incoming connections for `node`, click **Allow**.

To get an app icon: in Safari tap **Share → Add to Home Screen** (Chrome on Android: **⋮ → Add to Home screen**).

### Email the sign-in codes

Copy `apps/server/.env.example` to `apps/server/.env` and fill in the SMTP settings. With Gmail:

1. Turn on 2-Step Verification for your Google account.
2. Create an App Password at https://myaccount.google.com/apppasswords.
3. Set:

   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=you@gmail.com
   SMTP_PASS=<the 16-character app password>
   MAIL_FROM=StatLine <you@gmail.com>
   ```

4. Restart the server. On startup it prints "Sign-in codes are emailed via smtp.gmail.com".

Any SMTP provider works (iCloud, Outlook, SendGrid, Resend, Postmark…).

### If the site loads but no data shows up

- Open **Settings**. **Server → Status** shows whether the website can reach the API.
- Make sure the server terminal is running and shows a line for each request (e.g. `GET /api/search?q=lebron → 200`). If no lines appear, requests aren't reaching it.
- If you run the API on a different port or machine, set `API_URL` in `apps/web/.env` (see `apps/web/.env.example`) and restart the website.
- `Port 4000 is already in use`: another copy of the server is running. Stop it or set `PORT` in `apps/server/.env`.

### Tests and type checks

```bash
npm test
```

```bash
npm run typecheck
```

---

## 2. Keep it running on the Mac mini

The simplest option is [pm2](https://pm2.keymetrics.io/):

```bash
npm install -g pm2
```

```bash
pm2 start npm --name player-radar-api -- run start -w @player-radar/server
```

If you also want to serve the website from the Mac mini (instead of Vercel):

```bash
npm run build -w @player-radar/web
```

```bash
pm2 start npm --name player-radar-web -- run start -w @player-radar/web
```

```bash
pm2 save && pm2 startup
```

(`pm2 startup` prints one command to run so everything restarts after a reboot.)

### Keep-warm (temporary, while traffic is low)

`apps/server/scripts/keep-warm.mjs` requests the busiest API endpoints through the public URL:
today's and tomorrow's scoreboards, game days, injuries, the Trending boards and the top six trending
players' pages. That keeps the server's ESPN caches (most expire after 5 minutes) and the tunnel warm,
so the first visitor doesn't wait. It only makes read-only GETs and never signs in. PM2 runs it every
4 minutes as a cron job: it shows as `stopped` between runs, and each run logs one line
(`pm2 logs mystatline-warm`).

```bash
cd apps/server
pm2 start scripts/keep-warm.mjs --name mystatline-warm --cron-restart "*/4 * * * *" --no-autorestart --time
pm2 save
```

Remove it once there's enough real traffic: `pm2 delete mystatline-warm && pm2 save`.

Server settings go in `apps/server/.env` (copy `apps/server/.env.example`): `PORT`, `CORS_ORIGINS`, `DATA_DIR` and the `SMTP_*` email settings. Accounts, sessions and watchlists are stored as JSON files in `apps/server/data/`. Back up that folder to keep your accounts.

---

## 3. Make the API reachable from the internet (for Vercel)

When the website runs on Vercel, Vercel's servers forward `/api/*` to your Mac mini, so the API needs a public HTTPS address. Expose port 4000 with a tunnel; you don't need to open router ports.

**Option A: Tailscale Funnel (recommended, stable URL, free)**

1. Install Tailscale on the Mac mini and sign in.
2. Enable Funnel for your tailnet (the admin console prompts you the first time).
3. Run:

   ```bash
   tailscale funnel --bg 4000
   ```

   Your API is now at `https://<mac-mini-name>.<your-tailnet>.ts.net`.

**Option B: Cloudflare Tunnel.** `cloudflared tunnel --url http://localhost:4000` gives you a quick random URL. Set up a *named* tunnel if you want a stable one on your own domain.

Everything except `/api/health` and the sign-in routes requires a signed-in account. Anyone who finds the URL can create an account, so set up real email (above) so sign-ups have to confirm a working address.

---

## 4. Deploy the website to Vercel

1. In Vercel, **Add New → Project** and import the GitHub repo.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js and installs the npm workspace from the repo root automatically.
3. Add the environment variable `API_URL` = your tunnel URL from step 3, e.g. `https://mac-mini.tailnet.ts.net`.
4. Deploy. `API_URL` is read at build time, so **redeploy after changing it**.

---

## API reference

All routes except `/api/health` and the sign-in routes need `Authorization: Bearer <session token>`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check (public) |
| POST | `/api/auth/signup` | `{name, email, password}` → emails a code, returns a challenge |
| POST | `/api/auth/login` | `{email, password}` → emails a code, returns a challenge |
| POST | `/api/auth/verify` | `{challengeId, code}` → `{token, user}` |
| POST | `/api/auth/resend` | `{challengeId}` → sends a fresh code |
| POST | `/api/auth/forgot` | `{email}` → emails a reset code |
| POST | `/api/auth/reset` | `{challengeId, code, password}` → `{token, user}` |
| GET / PATCH | `/api/auth/me` | Current user / change name |
| POST | `/api/auth/logout` | End this session |
| GET | `/api/timeline` | Recent games for tracked players, newest first (signed in) |
| GET | `/api/players/:sport/:league/:id/upcoming` | Next 10 games for the player's team, with lines where posted |
| GET | `/api/lines/:sport/:league?ids=` | Closing lines + final scores for up to 12 past games |
| GET | `/api/games/:sport/:league/:eventId` | Box score: status, line score and every player's stats for both teams |
| GET | `/api/today?from=&to=` | Tracked players' games in a window (the site sends start of today → end of tomorrow), live first, with their box-score line and betting lines (signed in) |
| GET | `/api/schedule` | The tracked players' next games merged (each game once, with every tracked player in it), soonest first, with lines where posted (signed in; guests POST `/api/public/schedule`) |
| GET | `/api/leagues` | Supported leagues |
| GET | `/api/search?q=&league=` | Search players |
| GET | `/api/players/:sport/:league/:id` | Bio, season highlights, splits, next/last game |
| GET | `/api/players/:sport/:league/:id/gamelog` | Current-season game log |
| GET | `/api/leagues/:league/teams` | Teams in a league |
| GET | `/api/leagues/:league/teams/:teamId/roster` | Team roster |
| GET / POST | `/api/watchlist` | List players you track / track a player (`PlayerSummary` JSON body) |
| DELETE | `/api/watchlist/:league/:id` | Stop tracking |
| GET | `/api/feed` | Latest stats, last game and next game for every tracked player (signed in) |
| POST | `/api/public/feed`, `/api/public/timeline`, `/api/public/today` | Same for guests: body `{ "players": [...] }` (max 25), no account needed |

### About the data

Stats come from ESPN's public JSON endpoints (`site.api.espn.com`, `site.web.api.espn.com`). They're free and need no key, but they're **undocumented and unofficial**: fields can change without notice and they're intended for personal, non-commercial use. All ESPN-specific parsing lives in `apps/server/src/espn.ts`, so swapping in another provider later means changing one file. The server caches responses (5–60 minutes depending on the data) to stay polite.

Two leagues need more than ESPN gives:

- **Double-A** (Eastern, Southern and Texas Leagues): ESPN has no minor-league data, so it comes from MLB's public Stats API (`statsapi.mlb.com`, sportId 12) in `apps/server/src/milb.ts`: scores, box scores, standings, rosters, schedules, player pages, game logs and full minor-league careers. No betting lines, injuries or news there, so Double-A trends on box scores alone. Push alerts don't cover Double-A players yet.
- **College baseball**: ESPN has games, box scores and standings, but its athlete stats and game logs error out and its rosters list every past player. `apps/server/src/college-baseball.ts` rebuilds game logs and season lines from team box scores, and builds the player search from box scores too: the first start reads last season's games once (about 4,000, ~120 MB gzipped, paused while the app is in use) into `college-baseball-players.json` in the data folder, then adds each new day. ESPN lists conferences for only 15 of the 30 Division I conferences, so the other teams' games carry no conference tag.
