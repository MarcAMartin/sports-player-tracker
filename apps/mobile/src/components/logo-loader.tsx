import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View, type HostInstance } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedProps, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { c } from '@/lib/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

// Frame that fits the stadium lights above the line (same drawing as the brand page's logo).
const VB = { x: 196, y: 210, w: 1663, h: 1351 };
const BULBS = [414, 484, 555, 1446, 1516, 1586];
const CLIMB_MS = 1400;

// The logo's stat line (same points as Logo in icons.tsx), walked by the dot.
const POINTS = [
  [391, 1366],
  [752, 1009],
  [1026, 1201],
  [1563, 655],
] as const;
const LINE = `M${POINTS.map((p) => p.join(' ')).join('L')}`;
const SEGMENTS = POINTS.slice(1).map((p, i) => Math.hypot(p[0] - POINTS[i][0], p[1] - POINTS[i][1]));
const TOTAL = SEGMENTS.reduce((a, b) => a + b, 0);

/** Where the dot sits `t` (0-1) of the way up the line. */
function along(t: number) {
  'worklet';
  let d = t * TOTAL;
  for (let i = 0; i < SEGMENTS.length; i++) {
    if (d <= SEGMENTS[i] || i === SEGMENTS.length - 1) {
      const k = Math.min(1, d / SEGMENTS[i]);
      return { x: POINTS[i][0] + (POINTS[i + 1][0] - POINTS[i][0]) * k, y: POINTS[i][1] + (POINTS[i + 1][1] - POINTS[i][1]) * k };
    }
    d -= SEGMENTS[i];
  }
  return { x: POINTS[3][0], y: POINTS[3][1] };
}

/**
 * First-load animation: the StatLine logo's line, with its dot climbing from the bottom to the top,
 * red turning green on the way, and the line filling in behind it. When the dot lands, the two stadium
 * lights blink on and light up the line, hold, then fade (3 s a loop, same as the website). Loops until
 * the data arrives. `size` is the height.
 * It measures where it starts on screen and pads itself down so it sits in the middle of the screen.
 */
export function LogoLoader({ size = 96, inline = false }: { size?: number; inline?: boolean }) {
  const t = useSharedValue(0);
  const lit = useSharedValue(0);
  const { height } = useWindowDimensions();
  const box = useRef<HostInstance>(null);
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    t.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 0 }),
        withTiming(1, { duration: CLIMB_MS, easing: Easing.inOut(Easing.cubic) }),
        withTiming(1, { duration: 3000 - CLIMB_MS }),
      ),
      -1,
    );
    // Same 3 s: off while climbing, a flicker as the dot lands, on, then fade out.
    lit.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 0 }),
        withTiming(0, { duration: CLIMB_MS }),
        withTiming(1, { duration: 60 }),
        withTiming(0.15, { duration: 100 }),
        withTiming(1, { duration: 100 }),
        withTiming(0.35, { duration: 100 }),
        withTiming(1, { duration: 140 }),
        withTiming(1, { duration: 800 }),
        withTiming(0, { duration: 300 }),
        withTiming(0, { duration: 100 }),
      ),
      -1,
    );
  }, [t, lit]);
  const lights = useAnimatedProps(() => ({ opacity: lit.value }));

  const dot = useAnimatedProps(() => {
    const p = along(t.value);
    return { cx: p.x, cy: p.y, fill: interpolateColor(t.value, [0, 0.5, 1], ['#FF4D4D', '#F5B93B', '#34D399']) };
  });
  const trail = useAnimatedProps(() => ({ strokeDashoffset: TOTAL * (1 - t.value) }));

  return (
    <View
      ref={box}
      // Measured a frame after layout: straight away the position can still read 0 (not yet on screen).
      onLayout={inline ? undefined : () => requestAnimationFrame(() => box.current?.measureInWindow((_x, y) => setTop(y)))}
      style={
        inline
          ? { alignItems: 'center', paddingVertical: 12 }
          : { alignItems: 'center', paddingTop: top == null ? 0 : Math.max(24, height / 2 - top - size / 2), paddingBottom: 24, opacity: top == null ? 0 : 1 }
      }
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
    >
      <Svg width={(size * VB.w) / VB.h} height={size} viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}>
        <Defs>
          <LinearGradient id="loader-beam" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.text} stopOpacity={0.28} />
            <Stop offset="0.85" stopColor={c.text} stopOpacity={0} />
          </LinearGradient>
          <ClipPath id="loader-clip">
            <Rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} />
          </ClipPath>
        </Defs>
        <AnimatedG animatedProps={lights} clipPath="url(#loader-clip)">
          <Path d="M383 402H587L1364 2000H21Z" fill="url(#loader-beam)" />
          <Path d="M1413 402H1617L1988 2000H632Z" fill="url(#loader-beam)" opacity={0.7} />
        </AnimatedG>
        <Rect x="367" y="250" width="234" height="152" rx="26" fill={c.text} fillOpacity={0.22} />
        <Rect x="1398" y="250" width="234" height="152" rx="26" fill={c.text} fillOpacity={0.22} />
        <AnimatedG animatedProps={lights}>
          {BULBS.map((cx) => (
            <G key={cx} fill="#FFF6DF">
              <Circle cx={cx} cy="293" r="22" />
              <Circle cx={cx} cy="359" r="22" />
            </G>
          ))}
        </AnimatedG>
        <Path d={LINE} fill="none" stroke={c.text} strokeOpacity={0.18} strokeWidth="170" strokeLinecap="round" strokeLinejoin="round" />
        <AnimatedPath
          d={LINE}
          fill="none"
          stroke={c.text}
          strokeWidth="170"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={[TOTAL, TOTAL]}
          animatedProps={trail}
        />
        <AnimatedCircle r="187" animatedProps={dot} />
      </Svg>
    </View>
  );
}
