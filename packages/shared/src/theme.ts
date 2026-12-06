/** Design tokens (mirrored as CSS variables in apps/web/app/globals.css). */
export const palette = {
  // Navy, cream, blue and orange from the logo (apps/mobile/assets/brand/logo.svg).
  bg: '#0A1222',
  surface: '#111B2E',
  surfaceRaised: '#18253C',
  border: '#253552',
  text: '#EEF2F9',
  textMuted: '#8E9BB3',
  textDim: '#5F6D86',
  accent: '#4A86FF',
  accentSoft: 'rgba(74, 134, 255, 0.16)',
  accent2: '#FF6A2A',
  accent2Soft: 'rgba(255, 106, 42, 0.16)',
  cream: '#F7F2E8',
  win: '#34D399',
  loss: '#FF5C7A',
  warn: '#FFC24B',
} as const;

/** Readable fallback for team colours that are too dark to see on the navy background. */
const TEAM_FALLBACK = '#7FA6FF';

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

/** Team colours from ESPN are sometimes near-black; fall back to a light blue so they stay visible. */
export function teamColor(hex?: string): string {
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return TEAM_FALLBACK;
  const n = parseInt(hex, 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum < 40 ? TEAM_FALLBACK : `#${hex}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}
