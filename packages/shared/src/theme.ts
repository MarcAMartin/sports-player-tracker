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

/** ESPN's dark-background version of a team logo (same art, light outlines), or undefined if it has none. */
export function darkLogo(src?: string): string | undefined {
  if (!src || !/\/teamlogos\/[^/]+\/500\//.test(src)) return undefined;
  return src.replace(/\/500\//, '/500-dark/');
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function usable(hex?: string): string | undefined {
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return undefined;
  const [r, g, b] = rgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b < 40 ? undefined : `#${hex}`;
}

function close(a: string, b: string): boolean {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2) < 90;
}

/**
 * Two colours for one game that can be told apart: the home team keeps its colours (primary,
 * or its alternate when the primary is too dark to see); the visitors switch to their alternate
 * when theirs would look the same (e.g. Cowboys and Seahawks are both navy).
 */
export function matchupColors(
  away?: { color?: string; altColor?: string },
  home?: { color?: string; altColor?: string },
): { away: string; home: string } {
  const h = usable(home?.color) ?? usable(home?.altColor) ?? TEAM_FALLBACK;
  const options = [usable(away?.color), usable(away?.altColor), TEAM_FALLBACK, '#F7F2E8'];
  const a = options.find((x): x is string => !!x && !close(x, h)) ?? '#F7F2E8';
  return { away: a, home: h };
}
