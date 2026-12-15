import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View, type HostInstance } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
import { WORDMARK_BOX, WORDMARK_COLOR, WORDMARK_STROKES } from '@player-radar/shared';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

// Same timing as the website's loader: sign over WRITE_MS, hold, fade, start again every CYCLE_MS.
const CYCLE_MS = 3000;
const WRITE_MS = 1800;
const PAD = 40;
// Past the pen's radius (stroke width 44): where a stroke's dash waits before it is written.
const LEAD = 40;
const VB = { x: WORDMARK_BOX.x - PAD, y: WORDMARK_BOX.y - PAD, w: WORDMARK_BOX.w + PAD * 2, h: WORDMARK_BOX.h + PAD * 2 };

/**
 * Every pen stroke in writing order, each with when it starts and ends (0-1 of WRITE_MS). A letter's
 * pieces (the t's cross, the i's dot) are split into strokes of their own: Android restarts a dash
 * at each piece, so one dash across a whole letter would draw its pieces at the same time.
 */
const STROKES = (() => {
  const parts = WORDMARK_STROKES.flatMap((l) =>
    l.d
      .split('M')
      .filter(Boolean)
      .map((sub) => {
        const pts = sub.split('L').map((p) => p.trim().split(/\s+/).map(Number));
        let len = 0;
        for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        return { d: `M${sub}`, len: Math.max(1, len) };
      }),
  );
  const total = parts.reduce((sum, p) => sum + p.len, 0);
  let done = 0;
  return parts.map((p) => {
    const start = done / total;
    done += p.len;
    return { ...p, start, end: done / total };
  });
})();

function Stroke({ d, len, start, end, t }: (typeof STROKES)[number] & { t: SharedValue<number> }) {
  const props = useAnimatedProps(() => {
    // t runs 0-1 over the whole cycle; the pen writes during the first WRITE_MS of it.
    const w = (t.value * CYCLE_MS) / WRITE_MS;
    const k = Math.min(1, Math.max(0, (w - start) / (end - start)));
    // Before the pen reaches it the dash waits past the start of the path (by more than the pen's
    // radius), so its round end can't show as a dot.
    return { strokeDashoffset: (len + LEAD) * (1 - k) };
  });
  return <AnimatedPath d={d} strokeDasharray={[len, len + LEAD * 2]} animatedProps={props} />;
}

/**
 * Loading animation: "StatLine" signed with a pen in the promo card's orange (as on the launch screen), tilted 30 degrees up to the
 * right (same as the website). It signs, holds, fades and signs again until the data arrives.
 * `size` is the signature's height before the tilt.
 * Not `inline`, it measures where it starts on screen and pads itself down to the middle of the screen.
 */
export function LogoLoader({ size = 96, inline = false }: { size?: number; inline?: boolean }) {
  const t = useSharedValue(0);
  const { height } = useWindowDimensions();
  const box = useRef<HostInstance>(null);
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: CYCLE_MS, easing: Easing.linear }), -1);
  }, [t]);
  const fade = useAnimatedProps(() => {
    const ms = t.value * CYCLE_MS;
    return { opacity: ms < CYCLE_MS - 450 ? 1 : Math.max(0, (CYCLE_MS - 150 - ms) / 300) };
  });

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
      <View style={{ transform: [{ rotate: '-30deg' }] }}>
        <Svg width={(size * VB.w) / VB.h} height={size} viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}>
          <AnimatedG animatedProps={fade} fill="none" stroke={WORDMARK_COLOR} strokeWidth={44} strokeLinecap="round" strokeLinejoin="round">
            {STROKES.map((s, i) => (
              <Stroke key={i} {...s} t={t} />
            ))}
          </AnimatedG>
        </Svg>
      </View>
    </View>
  );
}
