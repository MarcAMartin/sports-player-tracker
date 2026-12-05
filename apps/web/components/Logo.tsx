/**
 * The StatLine radar logo: an orange basketball as the radar's silhouette, with the green
 * radar ring, sweep and blip on top
 * (same drawing as app/icon.svg). Static on purpose: no spinning sweep.
 * Plain SVG with no hooks, so the share image (app/opengraph-image.tsx) can use it too.
 */
export function Logo({ size = 28, tile = true }: { size?: number; tile?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false">
      {tile && <rect width="64" height="64" rx="14" fill="#070B12" />}
      <circle cx="32" cy="32" r="22" fill="#FF8A2B" />
      <g fill="none" stroke="#070B12" strokeOpacity="0.85" strokeWidth="2.2" strokeLinecap="round">
        <path d="M32 10.5V53.5M10.5 32H53.5" />
        <path d="M17.4 16C24.5 23 24.5 41 17.4 48M46.6 16C39.5 23 39.5 41 46.6 48" />
      </g>
      <path d="M32 32 L32 10 A22 22 0 0 1 51 21 Z" fill="#2BF5A6" fillOpacity="0.7" />
      <circle cx="32" cy="32" r="22" fill="none" stroke="#2BF5A6" strokeWidth="3" />
      <circle cx="42" cy="24" r="4" fill="#2BF5A6" stroke="#070B12" strokeWidth="1.5" />
    </svg>
  );
}
