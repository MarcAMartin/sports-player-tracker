import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { GOLD, GOLD_LINE } from './colors';

type Rect = { x: number; y: number; width: number; height: number };

/**
 * Where to hold the card: a light gold outline in a card's shape, the camera dimmed around it, and a
 * slow scan line while the scanner is looking.
 */
export function CardFrame({ frame, active }: { frame: Rect; active: boolean }) {
  const [sweep] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) {
      sweep.stopAnimation();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(sweep, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, sweep]);
  const r = 18;
  const dim = 'rgba(3,6,12,0.55)';
  const corner = 34;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Dim everything outside the card. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: frame.y, backgroundColor: dim }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: frame.y + frame.height, bottom: 0, backgroundColor: dim }} />
      <View style={{ position: 'absolute', left: 0, width: frame.x, top: frame.y, height: frame.height, backgroundColor: dim }} />
      <View style={{ position: 'absolute', left: frame.x + frame.width, right: 0, top: frame.y, height: frame.height, backgroundColor: dim }} />
      <View
        style={{
          position: 'absolute',
          left: frame.x,
          top: frame.y,
          width: frame.width,
          height: frame.height,
          borderRadius: r,
          borderWidth: 1.5,
          borderColor: GOLD_LINE,
          overflow: 'hidden',
        }}
      >
        {active && (
          <Animated.View
            style={{
              position: 'absolute',
              left: 12,
              right: 12,
              height: 2,
              borderRadius: 1,
              backgroundColor: GOLD,
              opacity: 0.7,
              transform: [{ translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [14, frame.height - 16] }) }],
            }}
          />
        )}
      </View>
      {/* Brighter gold corners. */}
      {[
        { left: frame.x - 3, top: frame.y - 3, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: r + 3 },
        { left: frame.x + frame.width - corner + 3, top: frame.y - 3, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: r + 3 },
        { left: frame.x - 3, top: frame.y + frame.height - corner + 3, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: r + 3 },
        { left: frame.x + frame.width - corner + 3, top: frame.y + frame.height - corner + 3, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: r + 3 },
      ].map((st, i) => (
        <View key={i} style={[{ position: 'absolute', width: corner, height: corner, borderColor: GOLD }, st]} />
      ))}
    </View>
  );
}
