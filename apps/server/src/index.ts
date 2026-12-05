import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '0.0.0.0';

const app = createApp({
  dataDir: process.env.DATA_DIR || path.resolve(here, '..', 'data'),
  apiToken: process.env.API_TOKEN || undefined,
  corsOrigins: process.env.CORS_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean),
});

app.listen(port, host, () => {
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
  console.log(`📡 Player Radar API listening on http://localhost:${port}`);
  if (lan) console.log(`   On your network:  http://${lan}:${port}  (use this from your phone)`);
  if (process.env.API_TOKEN) console.log('   Bearer token auth is ON');
});
