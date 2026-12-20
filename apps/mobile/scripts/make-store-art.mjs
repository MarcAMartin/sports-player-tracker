// Renders the App Store screenshots from store/art/screens.html (the app's UI with made-up players and teams:
// no real team logos, league marks, player photos or names), then the header and search-results art.
// Run: node apps/mobile/scripts/make-store-art.mjs   (needs Google Chrome)
//   → store/screenshots/*.png (6.9", 1320 × 2868), store/screenshots/medium-6.3/*.png (1206 × 2622),
//     store/art/bare/*.png (screens alone, for the header), store/header-3840x1646.png, store/search-results-3840x2560.png
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const store = join(here, '..', 'store');
const art = join(store, 'art');
const big = join(store, 'screenshots');
const medium = join(big, 'medium-6.3');
const bare = join(art, 'bare');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export const SLIDES = ['01-player-watch', '02-trending', '03-alerts', '04-profile', '05-box-score', '06-your-way', '07-card-scanner'];

function shoot(s, mode, file) {
  const url = `${pathToFileURL(join(art, 'screens.html')).href}?s=${s}&mode=${mode}`;
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=3', '--window-size=440,956', `--screenshot=${file}`, url], {
    stdio: 'ignore',
  });
}

for (const dir of [big, medium]) for (const f of readdirSync(dir)) if (f.endsWith('.png')) rmSync(join(dir, f));
mkdirSync(bare, { recursive: true });

for (const [i, name] of SLIDES.entries()) {
  const tmp = join(art, `.tmp-${name}.png`);
  shoot(i + 1, 'slide', tmp);
  // App Store screenshots: no transparency.
  await sharp(tmp).flatten({ background: '#0A1222' }).removeAlpha().png().toFile(join(big, `${name}.png`));
  await sharp(tmp).resize(1206, 2622).flatten({ background: '#0A1222' }).removeAlpha().png().toFile(join(medium, `${name}.png`));
  rmSync(tmp);
  shoot(i + 1, 'bare', join(bare, `${name}.png`));
  console.log(`wrote ${name}`);
}

await import('./make-search-asset.mjs');
