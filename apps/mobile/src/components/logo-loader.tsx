import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View, type HostInstance } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedProps, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { c } from '@/lib/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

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
 * red turning green on the way, and the line filling in behind it. Loops until the data arrives.
 * It measures where it starts on screen and pads itself down so it sits in the middle of the screen.
 */
export function LogoLoader({ size = 84, inline = false }: { size?: number; inline?: boolean }) {
  const t = useSharedValue(0);
  const { height } = useWindowDimensions();
  const box = useRef<HostInstance>(null);
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    t.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 0 }),
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.cubic) }),
        withTiming(1, { duration: 350 }),
      ),
      -1,
    );
  }, [t]);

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
      <Svg width={size * 1.45} height={size} viewBox="196 358 1663 1203">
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
