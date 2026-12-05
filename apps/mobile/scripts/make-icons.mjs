// Renders the StatLine icon set from the radar logo (apps/web/components/Logo.tsx).
// Run with `npm run icons -w @player-radar/mobile`; output goes to assets/images.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'images');
mkdirSync(out, { recursive: true });

const BG = '#070B12';
const ACCENT = '#2BF5A6';
const BLUE = '#5B8CFF';

/** The radar drawing in a 64-unit box, centred at (32, 32), radius 22. */
function radar(color = ACCENT, mono = false) {
  return `
    <circle cx="32" cy="32" r="22" fill="none" stroke="${color}" stroke-width="3"/>
    <circle cx="32" cy="32" r="12" fill="none" stroke="${color}" stroke-opacity="${mono ? 1 : 0.45}" stroke-width="2"/>
    <path d="M32 32 L32 10 A22 22 0 0 1 51 21 Z" fill="${color}" fill-opacity="${mono ? 1 : 0.55}"/>
    <circle cx="42" cy="24" r="3.5" fill="${color}"/>`;
}

/** `scale` = the radar's diameter as a share of the canvas. */
function svg({ size = 1024, scale = 0.6, bg = null, glow = false, color = ACCENT, mono = false }) {
  const k = (size * scale) / 44; // radar diameter is 44 units
  const t = size / 2 - 32 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="g" cx="50%" cy="42%" r="70%">
      <stop offset="0" stop-color="${BLUE}" stop-opacity="0.22"/>
      <stop offset="0.55" stop-color="${ACCENT}" stop-opacity="0.06"/>
      <stop offset="1" stop-color="${BG}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''}
  ${glow ? `<rect width="${size}" height="${size}" fill="url(#g)"/>` : ''}
  <g transform="translate(${t} ${t}) scale(${k})">${radar(color, mono)}</g>
</svg>`;
}

async function png(name, opts, flatten = false) {
  let img = sharp(Buffer.from(svg(opts)));
  if (flatten) img = img.flatten({ background: BG }).removeAlpha();
  await img.png().toFile(join(out, name));
  console.log('wrote', name);
}

// iOS app icon: full-bleed square, opaque (iOS rounds the corners itself).
await png('icon.png', { scale: 0.66, bg: BG, glow: true }, true);
// Android adaptive icon: the launcher crops to a circle / squircle inside the middle 66%.
await png('android-icon-foreground.png', { scale: 0.46 });
await png('android-icon-background.png', { scale: 0, bg: BG, glow: true }, true);
await png('android-icon-monochrome.png', { scale: 0.46, color: '#FFFFFF', mono: true });
// Launch screen: logo, wordmark and tagline (as on the share card), on the #070B12 background set in app.json.
{
  const W = 1200, H = 1000, L = 420; // L = logo tile size
  const k = (L * 0.66) / 44;
  const lx = W / 2 - L / 2, ly = 40;
  const launch = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect x="${lx}" y="${ly}" width="${L}" height="${L}" rx="${L * 0.22}" fill="${BG}" stroke="${ACCENT}" stroke-opacity="0.35" stroke-width="6"/>
  <g transform="translate(${W / 2 - 32 * k} ${ly + L / 2 - 32 * k}) scale(${k})">${radar()}</g>
  <text x="${W / 2}" y="${ly + L + 190}" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="150" font-weight="800" letter-spacing="-4" fill="#EAF0FA">My StatLine</text>
  <text x="${W / 2}" y="${ly + L + 290}" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="66" font-weight="600" fill="${ACCENT}">Modern Sports Player Tracker</text>
</svg>`;
  await sharp(Buffer.from(launch)).png().toFile(join(out, 'splash-icon.png'));
  console.log('wrote splash-icon.png');
}
// Android status-bar notification icon: white silhouette (only used if notifications are added).
await png('notification-icon.png', { size: 96, scale: 0.8, color: '#FFFFFF', mono: true });
// Expo web favicon.
await png('favicon.png', { size: 48, scale: 0.8, bg: BG }, true);
