// Renders the App Store "Search Results" creative asset (3840 × 2560) and the product page header (3840 × 1646)
// from the bare screens make-store-art.mjs draws (store/art/bare): made-up players and teams, no third-party marks.
// Run: node apps/mobile/scripts/make-store-art.mjs (renders the screens, then runs this)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const store = join(dirname(fileURLToPath(import.meta.url)), '..', 'store');
const shots = join(store, 'art', 'bare');

const W = 3840;
const H = 2560;
const BG = '#0A1222';
const ACCENT = '#4A86FF';
const ORANGE = '#FF6A2A';
const FONT = "'SF Pro Display', 'Helvetica Neue', Helvetica, Arial, sans-serif";

// The logo (assets/brand/logo.svg, a 2000-unit square) as a rounded tile.
const LOGO = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'brand', 'logo.svg'), 'utf8')
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '');
const logoTile = (x, y, size) => `
  <defs><clipPath id="tile"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.22}"/></clipPath></defs>
  <g clip-path="url(#tile)"><g transform="translate(${x} ${y}) scale(${size / 2000})">${LOGO}</g></g>
  <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.22}" fill="none" stroke="${ACCENT}" stroke-opacity="0.35" stroke-width="6"/>`;

// What sets StatLine apart (no league names: those are other people's marks).
const leagues = ['Live fantasy points', 'Trend score', 'Alerts', 'Season vs career'];
let x = 300;
const chips = leagues
  .map((l) => {
    const w = 64 + l.length * 25;
    const s = `<rect x="${x}" y="1790" width="${w}" height="104" rx="52" fill="#111B2E" stroke="#253552" stroke-width="3"/>
      <text x="${x + w / 2}" y="1858" text-anchor="middle" font-size="46" font-weight="700" fill="#C9D4E5">${l}</text>`;
    x += w + 20;
    return s;
  })
  .join('');

const background = `
<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" font-family="${FONT}">
  <defs>
    <radialGradient id="g1" cx="78%" cy="45%" r="55%">
      <stop offset="0" stop-color="${ACCENT}" stop-opacity="0.22"/><stop offset="1" stop-color="${ACCENT}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g2" cx="12%" cy="12%" r="45%">
      <stop offset="0" stop-color="${ORANGE}" stop-opacity="0.16"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="${BG}"/>
  <rect width="100%" height="100%" fill="url(#g1)"/>
  <rect width="100%" height="100%" fill="url(#g2)"/>
  ${logoTile(300, 450, 360)}
  <text x="300" y="1060" font-size="230" font-weight="800" fill="#FFFFFF" letter-spacing="-4">StatLine</text>
  <text x="300" y="1200" font-size="92" font-weight="600" fill="${ACCENT}">Sports Player Tracker</text>
  <text x="300" y="1440" font-size="100" font-weight="700" fill="#FFFFFF">Your players. Every stat.</text>
  <text x="300" y="1570" font-size="100" font-weight="700" fill="#FFFFFF">One feed.</text>
  <text x="300" y="1710" font-size="64" font-weight="500" fill="#8E9BB3">Follow players, not teams</text>
  ${chips}
</svg>`;

/** A screenshot as a rounded phone with a thin bezel, `h` pixels tall. */
async function phone(file, h) {
  const w = Math.round((h * 1320) / 2868);
  const r = Math.round(w * 0.12);
  const b = Math.round(w * 0.025);
  const img = await sharp(join(shots, file)).resize(w - 2 * b, h - 2 * b).png().toBuffer();
  const mask = Buffer.from(
    `<svg width="${w - 2 * b}" height="${h - 2 * b}"><rect width="100%" height="100%" rx="${r - b}" fill="#fff"/></svg>`,
  );
  const screen = await sharp(img).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const frame = Buffer.from(
    `<svg width="${w}" height="${h}"><rect width="100%" height="100%" rx="${r}" fill="#1A2333" stroke="#3A4860" stroke-width="4"/></svg>`,
  );
  return { buf: await sharp(frame).composite([{ input: screen, left: b, top: b }]).png().toBuffer(), w, h };
}

const shadow = (w, h, r) =>
  sharp(Buffer.from(`<svg width="${w + 200}" height="${h + 200}"><rect x="100" y="130" width="${w}" height="${h}" rx="${r}" fill="#000" fill-opacity="0.6"/></svg>`))
    .blur(40)
    .png()
    .toBuffer();

const back = await phone('02-trending.png', 1900);
const front = await phone('01-player-watch.png', 2180);
const backX = 3600 - back.w;
const frontX = 2080;
const backY = Math.round((H - back.h) / 2) - 40;
const frontY = Math.round((H - front.h) / 2) + 40;

await sharp(Buffer.from(background))
  .composite([
    { input: await shadow(back.w, back.h, back.w * 0.12), left: backX - 100, top: backY - 100 },
    { input: back.buf, left: backX, top: backY },
    { input: await shadow(front.w, front.h, front.w * 0.12), left: frontX - 100, top: frontY - 100 },
    { input: front.buf, left: frontX, top: frontY },
  ])
  .png()
  .toFile(join(store, 'search-results-3840x2560.png'));

console.log('wrote store/search-results-3840x2560.png');

// Product page header (3840 × 1646): three phones rising from the bottom edge, no text, since the
// App Store draws the app's name and icon over it. The phones sit in the middle so crops keep them.
const HW = 3840;
const HH = 1646;
const headerBg = `
<svg width="${HW}" height="${HH}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="h1" cx="50%" cy="35%" r="50%">
      <stop offset="0" stop-color="${ACCENT}" stop-opacity="0.25"/><stop offset="1" stop-color="${ACCENT}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="h2" cx="10%" cy="0%" r="45%">
      <stop offset="0" stop-color="${ORANGE}" stop-opacity="0.18"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="h3" cx="92%" cy="100%" r="40%">
      <stop offset="0" stop-color="${ORANGE}" stop-opacity="0.12"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="${BG}"/>
  <rect width="100%" height="100%" fill="url(#h1)"/>
  <rect width="100%" height="100%" fill="url(#h2)"/>
  <rect width="100%" height="100%" fill="url(#h3)"/>
</svg>`;

/** A phone placed at (x, y), cropped to what fits inside the header. */
async function placed(file, h, cx, y) {
  const p = await phone(file, h);
  const left = Math.round(cx - p.w / 2);
  const visible = Math.min(p.h, HH - y);
  const buf = await sharp(p.buf).extract({ left: 0, top: 0, width: p.w, height: visible }).png().toBuffer();
  const sh = await sharp(await shadow(p.w, p.h, p.w * 0.12))
    .extract({ left: 0, top: 0, width: p.w + 200, height: Math.min(p.h + 200, HH - y + 100) })
    .png()
    .toBuffer();
  return [
    { input: sh, left: left - 100, top: y - 100 },
    { input: buf, left, top: y },
  ];
}

await sharp(Buffer.from(headerBg))
  .composite([
    ...(await placed('02-trending.png', 2100, HW / 2 - 1080, 330)),
    ...(await placed('04-profile.png', 2100, HW / 2 + 1080, 330)),
    ...(await placed('01-player-watch.png', 2400, HW / 2, 170)),
  ])
  .png()
  .toFile(join(store, 'header-3840x1646.png'));

console.log('wrote store/header-3840x1646.png');
