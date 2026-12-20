import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function WatchIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg {...base} width={size} height={size} stroke={color}>
      <Path d="M6 3v18" />
      <Circle cx="6" cy="7" r="2" fill={color} />
      <Circle cx="6" cy="17" r="2" fill={color} />
      <Path d="M11 7h9M11 17h9M11 12h6" />
    </Svg>
  );
}

export function GamesIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg {...base} width={size} height={size} stroke={color}>
      <Rect x="3" y="4" width="18" height="16" rx="3" />
      <Path d="M3 12h18M7 8h5M7 16h5M16 7.5v1.5M16 15v1.5" />
    </Svg>
  );
}

export function RadarIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg {...base} width={size} height={size} stroke={color}>
      <Circle cx="12" cy="12" r="9" />
      <Circle cx="12" cy="12" r="4.5" opacity={0.6} />
      <Path d="M12 12 18.4 5.6" />
      <Circle cx="16" cy="9" r="1.4" fill={color} />
    </Svg>
  );
}

export function GearIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg {...base} width={size} height={size} stroke={color}>
      <Circle cx="12" cy="12" r="3" />
      <Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </Svg>
  );
}

export function SearchIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg {...base} width={size} height={size} stroke={color}>
      <Circle cx="11" cy="11" r="7" />
      <Path d="m20 20-3.5-3.5" />
    </Svg>
  );
}

/** Filter: three lines, shortest at the bottom. */
export function FilterIcon({ color, size = 16 }: { color: string; size?: number }) {
  return (
    <Svg {...base} width={size} height={size} stroke={color}>
      <Path d="M4 6h16M7 12h10M10 18h4" />
    </Svg>
  );
}

/**
 * The StatLine logo: a cream stat line rising to an orange dot under two stadium lights, on navy
 * (same drawing as apps/web/components/Logo.tsx and assets/brand/logo.svg). Below 40pt the lights
 * are left out so the line and dot stay legible; `tile={false}` draws just the line and dot.
 */
export function Logo({ size = 28, tile = true }: { size?: number; tile?: boolean }) {
  const lights = tile && size >= 40;
  return (
    <Svg width={size} height={size} viewBox="0 0 2000 2000">
      {tile && (
        <>
          <Defs>
            <LinearGradient id="statline-bg" x1="0" y1="0" x2="0.35" y2="1">
              <Stop offset="0" stopColor="#1A3054" />
              <Stop offset="0.45" stopColor="#11203D" />
              <Stop offset="1" stopColor="#091425" />
            </LinearGradient>
            <LinearGradient id="statline-beam" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.2" stopColor="#FFFFFF" stopOpacity={0.15} />
              <Stop offset="0.9" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="2000" height="2000" rx="440" fill="url(#statline-bg)" />
        </>
      )}
      {lights && (
        <>
          <Path d="M383 402H587L1364 2000H21Z" fill="url(#statline-beam)" />
          <Path d="M1413 402H1617L1988 2000H632Z" fill="url(#statline-beam)" opacity={0.7} />
          <Rect x="367" y="250" width="234" height="152" rx="26" fill="#213860" />
          <Rect x="1398" y="250" width="234" height="152" rx="26" fill="#213860" />
          <G fill="#DFD9D0">
            {[414, 484, 555, 1446, 1516, 1586].map((cx) => (
              <G key={cx}>
                <Circle cx={cx} cy="293" r="22" />
                <Circle cx={cx} cy="359" r="22" />
              </G>
            ))}
          </G>
        </>
      )}
      <Path d="M391 1366L752 1009L1026 1201L1563 655" fill="none" stroke="#F7F2E8" strokeWidth="170" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="1562" cy="655" r="187" fill="#FF6A2A" />
    </Svg>
  );
}

/**
 * Just the logo's stat line and orange dot, cropped tight, for inline use beside text (the Trending
 * button). `color` is the line, so it reads on light and dark backgrounds.
 */
export function LogoMark({ color, size = 16 }: { color: string; size?: number }) {
  return (
    <Svg width={size * 1.45} height={size} viewBox="296 458 1463 1003">
      <Path d="M391 1366L752 1009L1026 1201L1563 655" fill="none" stroke={color} strokeWidth="170" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="1562" cy="655" r="187" fill="#FF6A2A" />
    </Svg>
  );
}

/** Card Scanner: a card inside scan corners. */
export function ScanIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg {...base} width={size} height={size} stroke={color}>
      <Path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
      <Rect x="8.5" y="6.5" width="7" height="11" rx="1.2" />
      <Path d="M10.5 14.5h3" />
    </Svg>
  );
}
