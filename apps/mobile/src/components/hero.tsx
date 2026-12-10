import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Logo } from '@/components/icons';
import { T } from '@/components/ui';
import { c } from '@/lib/theme';

const LEAGUES = ['NBA', 'WNBA', 'NFL', 'MLB', 'Double-A', 'NHL', 'NCAA', 'Soccer'];

/** The two soft glows from the share card (apps/web/app/opengraph-image.tsx): blue top right, orange bottom left. */
export function HeroGlow() {
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="blue" cx="90%" cy="0%" rx="80%" ry="45%">
          <Stop offset="0" stopColor={c.accent} stopOpacity={0.24} />
          <Stop offset="1" stopColor={c.accent} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="orange" cx="0%" cy="100%" rx="80%" ry="45%">
          <Stop offset="0" stopColor={c.accent2} stopOpacity={0.12} />
          <Stop offset="1" stopColor={c.accent2} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#blue)" />
      <Rect width="100%" height="100%" fill="url(#orange)" />
    </Svg>
  );
}

/** Brand row: the logo tile, "My StatLine" and the tagline in blue. */
export function HeroBrand({ size = 64, right }: { size?: number; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ borderRadius: size * 0.25, borderWidth: 1.5, borderColor: 'rgba(74,134,255,0.35)', overflow: 'hidden' }}>
        <Logo size={size} />
      </View>
      <View style={{ flex: 1 }}>
        <T bold="heavy" style={{ fontSize: size * 0.42, letterSpacing: -0.8, lineHeight: size * 0.5 }}>
          My StatLine
        </T>
        <T tone="accent" bold size="sm">
          Modern Sports Player Tracker
        </T>
      </View>
      {right}
    </View>
  );
}

/** The landing pitch from the share card: headline, audience, blurb and leagues. */
export function HeroPitch() {
  return (
    <View style={{ gap: 10 }}>
      {/* Two lines, as on the share card; the first shrinks to fit narrow phones. */}
      <View>
        <T bold="heavy" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 40, letterSpacing: -1.4 }}>
          Your players. <T bold="heavy" tone="accent" style={{ fontSize: 40, letterSpacing: -1.4 }}>Every stat.</T>
        </T>
        <T bold="heavy" style={{ fontSize: 40, letterSpacing: -1.4, lineHeight: 44, color: c.accent2 }}>
          One feed.
        </T>
      </View>
      <T bold size="lg">
        For Card Collectors, Fantasy Owners and Sports Fans
      </T>
      <T tone="muted" size="md" style={{ lineHeight: 20 }}>
        Live scores, game logs, next games and season-vs-career radar charts for the athletes you follow.
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
        {LEAGUES.map((l) => (
          <View key={l} style={{ paddingHorizontal: 11, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
            <T size="xs" bold>
              {l}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}
