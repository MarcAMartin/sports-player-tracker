# 📡 Player Radar

Track your favorite athletes across the NBA, WNBA, NFL, MLB, NHL, college and soccer leagues: season stats, a "season vs career" radar chart, recent game logs, upcoming games and news.

One codebase, three apps, all in TypeScript:

| Path | What it is | Runs on |
| --- | --- | --- |
| `apps/server` | Node.js + Express API. Pulls **free, keyless public ESPN data**, caches it, and stores your watchlist. | Your Mac mini |
| `apps/web` | Next.js (React) website | Vercel (or locally) |
| `apps/mobile` | React Native app (Expo) | iOS + Android |
| `packages/shared` | Types, API client, radar math, React hooks, design tokens shared by everything | — |

```
 iPhone / Android ─┐
                   ├──► Player Radar API (Mac mini :4000) ──► ESPN public APIs
 Website (Vercel) ─┘         └─ data/watchlist.json
```

The watchlist lives on the server, so tracking a player on your phone shows up on the website too.

---

## 1. Run everything locally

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

- API: http://localhost:4000 (try http://localhost:4000/api/search?q=lebron)
- Website: http://localhost:3000

Or run them separately: `npm run server`, `npm run web`.

### Mobile app

In a second terminal, on the same Mac:

```bash
npm run mobile
```

- **On your phone:** install **Expo Go** from the App Store or Play Store and scan the QR code. The phone needs to be on the same Wi-Fi as the Mac mini. The app finds the API automatically, because it uses the IP of the machine running Expo.
- **iOS Simulator:** press `i` (needs Xcode). **Android emulator:** press `a` (needs Android Studio).

### Tests and type checks

```bash
npm test
```

```bash
npm run typecheck
```

---

## 2. Keep the API running on the Mac mini

The simplest option is [pm2](https://pm2.keymetrics.io/):

```bash
npm install -g pm2
```

```bash
pm2 start npm --name player-radar -- run start -w @player-radar/server
```

```bash
pm2 save && pm2 startup
```

(`pm2 startup` prints one command to run so the API restarts after a reboot.)

Optional settings go in `apps/server/.env` (copy `apps/server/.env.example`): `PORT`, `API_TOKEN`, `CORS_ORIGINS`, `DATA_DIR`.

---

## 3. Make the API reachable from the internet

The website on Vercel is served over HTTPS, so browsers will only call an **HTTPS** API. Phones away from home Wi-Fi also need a public address. Expose port 4000 with a tunnel; you don't need to open router ports.

**Option A: Tailscale Funnel (recommended, stable URL, free)**

1. Install Tailscale on the Mac mini and sign in.
2. Enable Funnel for your tailnet (the admin console prompts you the first time).
3. Run:

   ```bash
   tailscale funnel --bg 4000
   ```

   Your API is now at `https://<mac-mini-name>.<your-tailnet>.ts.net`.

**Option B: Cloudflare Tunnel.** `cloudflared tunnel --url http://localhost:4000` gives you a quick random URL. Set up a *named* tunnel if you want a stable one on your own domain.

Once it's public, lock it down in `apps/server/.env`:

```
API_TOKEN=some-long-random-string
CORS_ORIGINS=https://your-app.vercel.app,http://localhost:3000
```

> `API_TOKEN` is a light shared-secret check. It's sent from the browser, so anyone who inspects the website can find it. It keeps casual traffic out; it's not real user authentication.

---

## 4. Deploy the website to Vercel

1. Push the repo to GitHub, then **Add New → Project** in Vercel and import it.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js and installs the npm workspace from the repo root automatically.
3. Add environment variables:
   - `NEXT_PUBLIC_API_URL`: your tunnel URL from step 3, e.g. `https://mac-mini.tailnet.ts.net`
   - `NEXT_PUBLIC_API_TOKEN`: the same value as `API_TOKEN` (if you set one)
4. Deploy. These values are built into the site, so **redeploy after changing them**.

---

## 5. Build the mobile apps for real devices

Expo Go is perfect for development. To install the app on your phone without Expo Go, or to ship it to the stores, use [EAS Build](https://docs.expo.dev/build/introduction/):

```bash
cd apps/mobile
```

```bash
npx eas-cli@latest build --profile preview --platform ios
```

For standalone builds, create `apps/mobile/.env` with `EXPO_PUBLIC_API_URL=<your https tunnel URL>` (and `EXPO_PUBLIC_API_TOKEN` if used). Release builds block plain-HTTP LAN addresses, so use the HTTPS tunnel. App Store/TestFlight distribution needs an Apple Developer account; Android APKs can be installed directly.

---

## API reference

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check (no token needed) |
| GET | `/api/leagues` | Supported leagues |
| GET | `/api/search?q=&league=` | Search players |
| GET | `/api/players/:sport/:league/:id` | Bio, season highlights, splits, next/last game, news |
| GET | `/api/players/:sport/:league/:id/gamelog` | Current-season game log |
| GET | `/api/leagues/:league/teams` | Teams in a league |
| GET | `/api/leagues/:league/teams/:teamId/roster` | Team roster |
| GET | `/api/news?league=` | Headlines (mixed top stories without `league`) |
| GET / POST | `/api/watchlist` | List players you track / track a player (`PlayerSummary` JSON body) |
| DELETE | `/api/watchlist/:league/:id` | Stop tracking |
| GET | `/api/feed` | Latest stats, last game, next game and news for every tracked player |

### About the data

Stats come from ESPN's public JSON endpoints (`site.api.espn.com`, `site.web.api.espn.com`). They're free and need no key, but they're **undocumented and unofficial**: fields can change without notice and they're intended for personal, non-commercial use. All ESPN-specific parsing lives in `apps/server/src/espn.ts`, so swapping in another provider later means changing one file. The server caches responses (5–60 minutes depending on the data) to stay polite.
