import Svg, { Circle, Path, Rect } from 'react-native-svg';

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

/** The StatLine radar logo (same drawing as apps/web/components/Logo.tsx). */
export function Logo({ size = 28, tile = true }: { size?: number; tile?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {tile && <Rect width="64" height="64" rx="14" fill="#070B12" />}
      <Circle cx="32" cy="32" r="22" fill="none" stroke="#2BF5A6" strokeWidth="3" />
      <Circle cx="32" cy="32" r="12" fill="none" stroke="#2BF5A6" strokeOpacity={0.45} strokeWidth="2" />
      <Path d="M32 32 L32 10 A22 22 0 0 1 51 21 Z" fill="#2BF5A6" fillOpacity={0.55} />
      <Circle cx="42" cy="24" r="3.5" fill="#2BF5A6" />
    </Svg>
  );
}
