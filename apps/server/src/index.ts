import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { loadEnvFile } from './env';
import { createMailer } from './mailer';

const here = path.dirname(fileURLToPath(import.meta.url));
loadEnvFile(path.resolve(here, '..', '.env'));
const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '0.0.0.0';

const app = createApp({
  dataDir: process.env.DATA_DIR || path.resolve(here, '..', 'data'),
  mailer: createMailer(),
  corsOrigins: process.env.CORS_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean),
});

const server = app.listen(port, host, () => {
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
  console.log(`📡 Player Radar API listening on http://localhost:${port}`);
  if (lan) console.log(`   On your network:  http://${lan}:${port}  (use this from your phone)`);
  console.log(
    process.env.SMTP_HOST
      ? `   Sign-in codes are emailed via ${process.env.SMTP_HOST}`
      : '   SMTP not configured: sign-in codes will be printed here in the console',
  );
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') console.error(`❌ Port ${port} is already in use. Stop the other process or set PORT in apps/server/.env.`);
  else console.error(err);
  process.exit(1);
});
