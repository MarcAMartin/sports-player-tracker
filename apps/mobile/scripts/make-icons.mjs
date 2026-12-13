// Renders the StatLine icon set from the logo (assets/brand/logo.svg: a cream stat line rising to an
// orange dot under two stadium lights, on navy).
// Run with `npm run icons -w @player-radar/mobile`; output goes to assets/images, plus the website's
// app/apple-icon.png and public/icon-*.png (Add to Home Screen icons).
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'assets', 'images');
mkdirSync(out, { recursive: true });

const BG = '#0A1222';
const BLUE = '#4A86FF';
const CREAM = '#F7F2E8';
const ORANGE = '#FF6A2A';

/** The full logo, a 2000-unit square (navy gradient, lights, line and dot). */
const LOGO = readFileSync(join(here, '..', 'assets', 'brand', 'logo.svg'), 'utf8');
const inner = LOGO.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

const LINE = 'M391 1366L752 1009L1026 1201L1563 655';
/** Just the line and dot, in the logo's 2000-unit box. `color` makes a one-colour silhouette. */
function mark(color) {
  return `<path d="${LINE}" fill="none" stroke="${color ?? CREAM}" stroke-width="170" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="1562" cy="655" r="187" fill="${color ?? ORANGE}"/>`;
}
/** The logo's navy gradient as a full-canvas background. */
const BG_DEFS = `<linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
  <stop offset="0" stop-color="#1A3054"/><stop offset="0.45" stop-color="#11203D"/><stop offset="1" stop-color="#091425"/>
</linearGradient>`;

/**
 * `art`: 'full' (lights and all), 'mark' (line and dot on the navy gradient) or a colour for a
 * transparent one-colour mark. `scale` = the art's width as a share of the canvas.
 */
function svg({ size = 1024, art = 'full', scale = 1, bg = true }) {
  const k = (size * scale) / 2000;
  const t = (size - 2000 * k) / 2;
  let body;
  if (art === 'full') body = inner;
  else if (art === 'mark') body = mark();
  else body = mark(art);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>${BG_DEFS}</defs>
  ${bg ? `<rect width="${size}" height="${size}" fill="url(#bg)"/>` : ''}
  <g transform="translate(${t} ${t}) scale(${k})">${body}</g>
</svg>`;
}

async function png(name, opts, dir = out) {
  let img = sharp(Buffer.from(svg(opts)));
  if (opts.bg !== false) img = img.flatten({ background: BG }).removeAlpha();
  await img.png().toFile(join(dir, name));
  console.log('wrote', name);
}

// iOS app icon: the full logo, full-bleed and opaque (iOS rounds the corners itself).
await png('icon.png', { art: 'full' });
// Android adaptive icon: the launcher crops to a circle / squircle inside the middle 66%, so the
// foreground is just the line and dot, smaller, over the navy gradient background.
await png('android-icon-foreground.png', { art: 'mark', scale: 0.62, bg: false });
await png('android-icon-background.png', { art: 'mark', scale: 0 });
await png('android-icon-monochrome.png', { art: '#FFFFFF', scale: 0.62, bg: false });
// Launch screen: the logo's lights, line and dot drawn straight onto the #0A1222 background (no
// app-icon tile), the beams falling across the signed "My StatLine" script from the promo card.
{
  const W = 1200, H = 1060, L = 860; // L = logo art size
  const k = L / 2000;
  const lx = W / 2 - L / 2, ly = 0;
  const art = inner.replace(/<rect width="2000" height="2000"[^>]*\/>/, ''); // drop the navy square
  // "My StatLine" signed in orange script, as on the promo card (outlined Mr Dafoe from assets/brand/wordmark-script.svg).
  const script = readFileSync(join(here, '..', 'assets', 'brand', 'wordmark-script.svg'), 'utf8').match(/<path[\s\S]*?\/>/)[0];
  const sigY = ly + L + 20; // the script's baseline
  const launch = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>${LOGO.match(/<defs>([\s\S]*?)<\/defs>/)[1]}</defs>
  <g transform="translate(${lx} ${ly}) scale(${k})">${art.replace(/<defs>[\s\S]*?<\/defs>/, '')}</g>
  <g transform="rotate(-6 ${W / 2} ${sigY}) translate(${W / 2} ${sigY}) scale(0.8) translate(${-W / 2} 0)">${script}</g>
</svg>`;
  await sharp(Buffer.from(launch)).png().toFile(join(out, 'splash-icon.png'));
  console.log('wrote splash-icon.png');
}
// Android status-bar notification icon: white silhouette.
await png('notification-icon.png', { size: 96, art: '#FFFFFF', scale: 0.9, bg: false });
// Expo web favicon: line and dot only (the lights turn to noise at this size).
await png('favicon.png', { size: 48, art: 'mark', scale: 1.05 });

// Website icons (apps/web): full-bleed squares; the maskable one keeps the art inside the safe zone.
const web = join(here, '..', '..', 'web');
await png('apple-icon.png', { size: 180, art: 'full' }, join(web, 'app'));
await png('icon-192.png', { size: 192, art: 'full' }, join(web, 'public'));
await png('icon-512.png', { size: 512, art: 'full' }, join(web, 'public'));
await png('icon-maskable-512.png', { size: 512, art: 'mark', scale: 0.7 }, join(web, 'public'));
