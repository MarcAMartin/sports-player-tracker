# Player Radar — mobile (Expo / React Native)

See the root `README.md` for full setup. Quick start from the repo root:

```bash
npm run server
```

```bash
npm run mobile
```

Scan the QR code with Expo Go (same Wi-Fi as the machine running the server).

- Screens live in `src/app` (Expo Router): `(tabs)/` holds Timeline, Tracker and Settings; `login`, `browse`, `player/` and `team/` are stack screens.
- Shared logic (API client, hooks, radar math, colors) comes from `packages/shared`.
- The API URL is detected from the Expo dev server host. Override it with `EXPO_PUBLIC_API_URL` (see `.env.example`).
