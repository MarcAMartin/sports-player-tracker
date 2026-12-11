import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startAlertWorker } from './alerts';
import { createApns } from './apns';
import { createWebPush } from './webpush';
import { createLiveActivityStore } from './live-activity';
import { createApp } from './app';
import { warmTrending } from './trending';
import { warmTracked } from './warm-tracked';
import { startCbbIndex } from './college-baseball';
import { loadEnvFile } from './env';
import { createMailer } from './mailer';
import { createFileStorage } from './storage';
import { createMysqlStorage } from './storage-mysql';

const here = path.dirname(fileURLToPath(import.meta.url));
loadEnvFile(path.resolve(here, '..', '.env'));
const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '0.0.0.0';

const databaseUrl = process.env.DATABASE_URL || undefined;
const storage = databaseUrl ? createMysqlStorage(databaseUrl) : undefined;
if (storage) {
  try {
    await storage.check();
  } catch (err) {
    console.error(`❌ Can't use the MySQL database in DATABASE_URL: ${(err as Error).message}`);
    console.error('   Create or update it with: mysql -u root -h 127.0.0.1 < apps/server/db/schema.sql');
    process.exit(1);
  }
}

const dataDir = process.env.DATA_DIR || path.resolve(here, '..', 'data');
const store = storage ?? createFileStorage(dataDir);
const liveActivities = createLiveActivityStore(dataDir);
const webPush = createWebPush();
const app = createApp({
  dataDir,
  liveActivities,
  webPushKey: webPush.publicKey,
  storage: store,
  mailer: createMailer(),
  corsOrigins: process.env.CORS_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean),
});

const server = app.listen(port, host, () => {
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
  console.log(`📡 StatLine API listening on http://localhost:${port}`);
  if (lan) console.log(`   On your network:  http://${lan}:${port}  (use this from your phone)`);
  console.log(`   Data is stored in ${storage ? 'MySQL' : 'JSON files'}`);
  console.log(
    process.env.SMTP_HOST
      ? `   Sign-in codes are emailed via ${process.env.SMTP_HOST}`
      : '   SMTP not configured: sign-in codes will be printed here in the console',
  );
});

// Trending players: build every league's week once at start-up and keep it fresh.
warmTrending();
// Player Watch: keep every tracked player's profile, game log and team schedule fresh.
warmTracked(store.watchlists);
// College baseball players (search, teams): built from box scores, saved in the data folder.
startCbbIndex(dataDir);

// Push alerts: checks tracked players' games every 30 s and sends through Apple (APNs).
const apns = createApns();
startAlertWorker({ storage: store, sender: apns, dataDir, live: liveActivities, web: webPush });
console.log(apns.live ? '   Push alerts: sending through APNs' : '   Push alerts: no APNs key set (APNS_KEY_PATH / APNS_KEY_ID / APNS_TEAM_ID), alerts are only logged');
console.log(webPush.live ? '   Website push: on (VAPID)' : '   Website push: off (no VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)');

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') console.error(`❌ Port ${port} is already in use. Stop the other process or set PORT in apps/server/.env.`);
  else console.error(err);
  process.exit(1);
});
