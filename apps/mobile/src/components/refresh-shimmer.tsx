import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { c } from '@/lib/theme';

/** While a screen refreshes data it's already showing, its cards' outlines glow in step. */
const Ctx = createContext<{ active: boolean; glow?: SharedValue<number> }>({ active: false });

export function RefreshShimmer({ active, children }: { active: boolean; children: ReactNode }) {
  const glow = useSharedValue(0);
  useEffect(() => {
    if (active) {
      glow.value = 0;
      glow.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    } else {
      cancelAnimation(glow);
      glow.value = withTiming(0, { duration: 250 });
    }
  }, [active, glow]);
  return <Ctx.Provider value={{ active, glow }}>{children}</Ctx.Provider>;
}

/** Drop inside a card (as its last child): an outline over the card's own border that pulses while refreshing. */
export function ShimmerOutline({ radius = 14 }: { radius?: number }) {
  const { active, glow } = useContext(Ctx);
  if (!active || !glow) return null;
  return <Outline glow={glow} radius={radius} />;
}

function Outline({ glow, radius }: { glow: SharedValue<number>; radius: number }) {
  const style = useAnimatedStyle(() => ({ opacity: 0.15 + glow.value * 0.75 }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { margin: -1, borderRadius: radius, borderWidth: 1.5, borderColor: c.accent }, style]}
    />
  );
}
