/**
 * The StatLine logo: a cream stat line rising to an orange dot under two stadium lights, on navy
 * (same drawing as apps/mobile/assets/brand/logo.svg and app/icon.svg).
 * Below 40px the lights are left out so the line and dot stay legible.
 * `tile={false}` draws just the line and dot, for use on the page's own background.
 * Plain SVG with no hooks, so the share image (app/opengraph-image.tsx) can use it too.
 */
export function Logo({ size = 28, tile = true }: { size?: number; tile?: boolean }) {
  const lights = tile && size >= 40;
  return (
    <svg width={size} height={size} viewBox="0 0 2000 2000" aria-hidden focusable="false">
      {tile && (
        <>
          <defs>
            <linearGradient id="statline-bg" x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stopColor="#1A3054" />
              <stop offset="0.45" stopColor="#11203D" />
              <stop offset="1" stopColor="#091425" />
            </linearGradient>
            <linearGradient id="statline-beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.2" stopColor="#FFFFFF" stopOpacity="0.15" />
              <stop offset="0.9" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="2000" height="2000" rx="440" fill="url(#statline-bg)" />
        </>
      )}
      {lights && (
        <>
          <path d="M383 402H587L1364 2000H21Z" fill="url(#statline-beam)" />
          <path d="M1413 402H1617L1988 2000H632Z" fill="url(#statline-beam)" opacity="0.7" />
          <rect x="367" y="250" width="234" height="152" rx="26" fill="#213860" />
          <rect x="1398" y="250" width="234" height="152" rx="26" fill="#213860" />
          <g fill="#DFD9D0">
            {[414, 484, 555, 1446, 1516, 1586].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy="293" r="22" />
                <circle cx={cx} cy="359" r="22" />
              </g>
            ))}
          </g>
        </>
      )}
      <path
        d="M391 1366L752 1009L1026 1201L1563 655"
        fill="none"
        stroke="#F7F2E8"
        strokeWidth="170"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="1562" cy="655" r="187" fill="#FF6A2A" />
    </svg>
  );
}

/**
 * Just the logo's stat line and orange dot, cropped tight, for inline use next to text (the Trending
 * button). The line takes the text color so it reads on light and dark backgrounds.
 */
export function LogoMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size * 1.45} height={size} viewBox="296 458 1463 1003" aria-hidden focusable="false" className="logo-mark">
      <path d="M391 1366L752 1009L1026 1201L1563 655" fill="none" stroke="currentColor" strokeWidth="170" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="1562" cy="655" r="187" fill="#FF6A2A" />
    </svg>
  );
}

const HERO_LINE = "M391 1366L752 1009L1026 1201L1563 655";

/**
 * The brand page's logo: the bare stat line and dot (no app-icon tile), drawn like the loading
 * indicator: the dot climbs the line, red turning green, the line filling in behind it, then it
 * holds for a few seconds before playing again.
 */
export function HeroMark({ height = 64 }: { height?: number }) {
  const ease = "0.65 0 0.35 1;0 0 1 1";
  const dur = "5s";
  const keys = "0;0.32;1"; // climb in the first 1.6 s, then hold
  return (
    <svg className="hero-mark" height={height} width={(height * 1663) / 1203} viewBox="196 358 1663 1203" role="img" aria-label="StatLine">
      <path d={HERO_LINE} className="hero-mark-track" />
      <path d={HERO_LINE} className="hero-mark-line" pathLength={100} strokeDasharray="100 100">
        <animate attributeName="stroke-dashoffset" values="100;0;0" keyTimes={keys} calcMode="spline" keySplines={ease} dur={dur} repeatCount="indefinite" />
      </path>
      <circle r="187">
        <animateMotion path={HERO_LINE} keyPoints="0;1;1" keyTimes={keys} calcMode="spline" keySplines={ease} dur={dur} repeatCount="indefinite" />
        <animate attributeName="fill" values="#FF4D4D;#F5B93B;#34D399;#34D399" keyTimes="0;0.16;0.32;1" dur={dur} repeatCount="indefinite" />
      </circle>
    </svg>
  );
}
