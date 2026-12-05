// PM2 processes for the Player Radar backend on the Mac mini.
//
//   pm2 start ecosystem.config.cjs     # start (or add) both processes
//   pm2 restart mystatline-api         # after pulling new code
//   pm2 logs mystatline-api            # watch requests and sign-in codes
//
// Only touch these processes by name: other apps (e.g. bridger) share this PM2.
// The tunnel uses its own folder, ~/.cloudflared-mystatline, and never ~/.cloudflared.
const os = require('node:os');
const path = require('node:path');

const tunnelDir = path.join(os.homedir(), '.cloudflared-mystatline');

module.exports = {
  apps: [
    {
      name: 'mystatline-api',
      cwd: path.join(__dirname, 'apps/server'),
      script: 'npm',
      args: 'run start',
      // PORT, HOST and DATABASE_URL come from apps/server/.env
      autorestart: true,
      max_restarts: 20,
      restart_delay: 3000,
      time: true,
    },
    {
      name: 'mystatline-tunnel',
      script: 'cloudflared',
      args: ['tunnel', '--no-autoupdate', '--config', path.join(tunnelDir, 'config.yml'), 'run'],
      interpreter: 'none',
      autorestart: true,
      restart_delay: 5000,
      time: true,
    },
  ],
};
