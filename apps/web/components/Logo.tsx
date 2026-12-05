/**
 * The StatLine radar logo (same drawing as app/icon.svg). Static on purpose: no spinning sweep.
 * Plain SVG with no hooks, so the share image (app/opengraph-image.tsx) can use it too.
 */
export function Logo({ size = 28, tile = true }: { size?: number; tile?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false">
      {tile && <rect width="64" height="64" rx="14" fill="#070B12" />}
      <circle cx="32" cy="32" r="22" fill="none" stroke="#2BF5A6" strokeWidth="3" />
      <circle cx="32" cy="32" r="12" fill="none" stroke="#2BF5A6" strokeOpacity="0.45" strokeWidth="2" />
      <path d="M32 32 L32 10 A22 22 0 0 1 51 21 Z" fill="#2BF5A6" fillOpacity="0.55" />
      <circle cx="42" cy="24" r="3.5" fill="#2BF5A6" />
    </svg>
  );
}
