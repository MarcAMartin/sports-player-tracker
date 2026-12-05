/** Design tokens shared by the web and mobile apps so both look like one product. */
export const palette = {
  bg: '#070B12',
  surface: '#0F1622',
  surfaceRaised: '#162031',
  border: '#22304A',
  text: '#EAF0FA',
  textMuted: '#8B98AE',
  textDim: '#5E6B82',
  accent: '#2BF5A6',
  accentSoft: 'rgba(43, 245, 166, 0.14)',
  accent2: '#5B8CFF',
  accent2Soft: 'rgba(91, 140, 255, 0.18)',
  win: '#2BF5A6',
  loss: '#FF5C7A',
  warn: '#FFC24B',
} as const;

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

/** Team colours from ESPN are sometimes near-black; fall back to the accent so they stay visible. */
export function teamColor(hex?: string): string {
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return palette.accent2;
  const n = parseInt(hex, 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum < 40 ? palette.accent2 : `#${hex}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}
