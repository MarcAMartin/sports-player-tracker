# StatLine mobile (iOS + Android)

Expo SDK 58 / React Native app for phones (iPhone only on iOS, no tablet layouts). It reuses
`packages/shared` (API client, types, fantasy points, formatters and the `AuthProvider` /
`WatchlistProvider` / `useAsync` hooks) and talks to the production API at
`https://api.mystatlineapi.com` directly.

| Tab | What it does |
| --- | --- |
| Player Watch | Tracked players' live games first (box-score lines, live Standard / Half / PPR fantasy points), later today, tomorrow, then recent games. Refreshes every 20 s while live, every 2 min otherwise, and on return to the foreground. Compact / Full toggle is remembered. |
| Games | Date strip, league chips in priority order (off-season last; tapping a league with no games jumps to its next game day), injury strip per league, betting lines. Tap a game for the box score or match preview, with track buttons. |
| Tracker / Add Player | Search-as-you-type + track, tracked-player cards. |
| Settings | Account name, sign out, delete account (password-confirmed, then all local data is wiped), privacy / support links. |

Sign-in is email + password + emailed 6-digit code; guests keep a local list that moves into the
account on sign-in. The session token is stored in the Keychain / Keystore (`expo-secure-store`),
the guest list and preferences in `expo-sqlite/kv-store`.

## Run it

From the repo root: `npm install` (once). Then:

```bash
npm run ios -w @player-radar/mobile
```

```bash
npm run android -w @player-radar/mobile
```

Both start Metro and open Expo Go in the iOS Simulator / Android emulator (needs Xcode, or
Android Studio with an emulator). Everything the app uses ships in Expo Go, so no native build is
needed for day-to-day work. To use a local API instead of production:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.20:4010 npm run start -w @player-radar/mobile
```

Checks:

```bash
npm run typecheck -w @player-radar/mobile
```

```bash
npm run lint -w @player-radar/mobile
```

```bash
npx expo-doctor --cwd apps/mobile
```

Icons and the launch screen (logo, "My StatLine", tagline) are generated from the radar logo;
rerun after changing it:

```bash
npm run icons -w @player-radar/mobile
```

Expo Go shows its own icon and splash. To see the real ones, build the app natively (needs Xcode
and CocoaPods; `ios/` and `android/` are generated and git-ignored). CocoaPods fails with an
`Encoding::CompatibilityError` unless the shell has a UTF-8 locale, hence the `LANG`:

```bash
cd apps/mobile && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 npx expo run:ios
```

## TestFlight upload from this Mac (builds 1-6)

Needs Xcode signed in to an Apple ID on THE MICKER STUDIOS LLC team (FXLS899JAF). Bump
`expo.ios.buildNumber` in `app.json` first (each upload needs a new number; build 1 is taken). The
archive is built unsigned and signed for App Store distribution at export: automatic signing during
the archive wants a development profile, which needs a registered iPhone the team doesn't have.

```bash
cd apps/mobile && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 npx expo prebuild --platform ios --clean && git checkout package.json
```

```bash
cd apps/mobile/ios && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 xcodebuild -workspace StatLine.xcworkspace -scheme StatLine -configuration Release -destination 'generic/platform=iOS' -archivePath build/StatLine.xcarchive DEVELOPMENT_TEAM=FXLS899JAF CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO archive
```

Then give the archived app its push entitlement (an unsigned archive has none, and export keeps
what the app is signed with), so App Store signing turns push on:

```bash
cd apps/mobile/ios && A=build/StatLine.xcarchive/Products/Applications/StatLine.app && /usr/libexec/PlistBuddy -c 'Add :aps-environment string production' /tmp/statline-ent.plist && codesign --force --deep -s - "$A" && codesign --force -s - --entitlements /tmp/statline-ent.plist "$A"
```

```bash
cd apps/mobile/ios && xcodebuild -exportArchive -archivePath build/StatLine.xcarchive -exportOptionsPlist ../scripts/ExportOptions.plist -exportPath build/export -allowProvisioningUpdates
```

The export uploads straight to App Store Connect; the build reaches the "Internal Testers" TestFlight
group (automatic distribution) once Apple finishes processing it.

## Build and submit (EAS)

Nothing here is account-bound yet. You run these yourself, once you have an Expo account and the
Apple Developer Program / Google Play Console accounts. Run them from `apps/mobile`.

1. The iOS bundle ID is `com.mystatline.statline` (the App Store app "Statline: Your Sports Players", since 2026-12-21); the Android package stays `com.mystatline.app`. Neither can change after the first store upload.
2. Log in and link the project (adds `extra.eas.projectId` and `owner` to `app.json`; commit that):

   ```bash
   npx eas-cli@latest login
   ```

   ```bash
   npx eas-cli@latest init
   ```

3. Builds (`eas.json` profiles):

   ```bash
   npx eas-cli@latest build --profile development --platform all
   ```

   ```bash
   npx eas-cli@latest build --profile preview --platform android
   ```

   ```bash
   npx eas-cli@latest build --profile production --platform all
   ```

   `development` = dev client (iOS simulator build, Android APK), `preview` = internal test build,
   `production` = store builds (build numbers auto-increment on EAS). EAS creates and stores the
   signing credentials when asked.

4. Submit (create the app in App Store Connect first and put its numeric ID in
   `eas.json → submit.production.ios.ascAppId`; for Google Play, upload the first AAB by hand and
   give EAS a service-account key):

   ```bash
   npx eas-cli@latest submit --profile production --platform ios
   ```

   ```bash
   npx eas-cli@latest submit --profile production --platform android
   ```

Listing text, keywords, screenshot sizes, privacy answers and review notes are drafted in
[store/metadata.md](store/metadata.md). The privacy policy and support pages it links to
(`www.mystatline.com/privacy`, `/support`) still need to be published on the website.
