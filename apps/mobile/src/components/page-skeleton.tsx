import { useEffect, useState, type ReactNode } from 'react';
import { Animated, useWindowDimensions, View, type DimensionValue, type ViewStyle } from 'react-native';

/** Which page is loading: the placeholders follow that page's real layout. */
export type SkeletonShape = 'game' | 'player' | 'list' | 'blocks';

const BONE = 'rgba(203, 213, 225, 0.12)';
const CARD = 'rgba(203, 213, 225, 0.05)';

function Bone({ w = '100%', h = 12, r = 6, style }: { w?: DimensionValue; h?: number; r?: number; style?: ViewStyle }) {
  return <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: BONE }, style]} />;
}
const Dot = ({ size }: { size: number }) => <Bone w={size} h={size} r={size / 2} />;
const Row = ({ children, gap = 10, style }: { children: ReactNode; gap?: number; style?: ViewStyle }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>
);
const Card = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => (
  <View style={[{ backgroundColor: CARD, borderRadius: 14, padding: 14, gap: 10 }, style]}>{children}</View>
);

// Heights are the real cards' heights on the phone, so nothing jumps when the page fills in.
/** Box score: scoreboard (logos, scores, line score, betting chips), the ad card, then the court / plays card. */
function GameSkeleton() {
  return (
    <>
      <Card style={{ gap: 14, height: 289, justifyContent: 'space-between' }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Dot size={44} />
            <Bone w={36} h={10} />
          </View>
          <Bone w={60} h={40} r={8} />
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Bone w={80} h={12} />
            <Bone w={40} h={10} />
          </View>
          <Bone w={60} h={40} r={8} />
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Dot size={44} />
            <Bone w={36} h={10} />
          </View>
        </Row>
        <View style={{ gap: 10, paddingHorizontal: 40 }}>
          <Bone h={10} />
          <Bone h={14} />
          <Bone h={14} />
        </View>
        <Row style={{ justifyContent: 'center' }}>
          <Bone w={70} h={22} r={8} />
          <Bone w={130} h={22} r={8} />
        </Row>
        <Bone w={170} h={22} r={8} style={{ alignSelf: 'center' }} />
      </Card>
      <Card style={{ height: 61, justifyContent: 'center' }}>
        <Row>
          <Bone w={40} h={40} r={10} />
          <View style={{ flex: 1, gap: 8 }}>
            <Bone w="70%" h={12} />
            <Bone w="50%" h={10} />
          </View>
          <Bone w={80} h={30} r={10} />
        </Row>
      </Card>
      <Card style={{ gap: 14, height: 420 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Bone w={120} h={16} />
          <Bone w={150} h={34} r={12} />
        </Row>
        <Bone h={185} r={4} />
        <Bone w="60%" h={12} />
        <Bone w="55%" h={12} />
      </Card>
    </>
  );
}

/** Player: header (photo, name, Track / ESPN), season stat tiles, then the radar card. */
function PlayerSkeleton() {
  return (
    <>
      <Card style={{ height: 133, justifyContent: 'center' }}>
        <Row gap={16}>
          <Dot size={84} />
          <View style={{ flex: 1, gap: 10 }}>
            <Bone w="70%" h={10} />
            <Bone w="85%" h={20} />
            <Bone w={50} h={10} />
            <Row>
              <Bone w={100} h={36} r={10} />
              <Bone w={76} h={36} r={10} />
            </Row>
          </View>
        </Row>
      </Card>
      <Card style={{ gap: 12, height: 127, justifyContent: 'center' }}>
        <Bone w="65%" h={12} />
        <Row gap={8}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ flex: 1, height: 72, borderRadius: 10, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Bone w={44} h={18} />
              <Bone w={28} h={8} />
            </View>
          ))}
        </Row>
      </Card>
      <Card style={{ gap: 16, alignItems: 'center', height: 358 }}>
        <Bone w="55%" h={12} style={{ alignSelf: 'flex-start' }} />
        <Dot size={240} />
        <Row>
          <Bone w={110} h={10} />
          <Bone w={70} h={10} />
        </Row>
      </Card>
    </>
  );
}

/** Leaders / Trending: chips or a heading, then ranked rows (rank, photo, name and team, value). */
function ListSkeleton() {
  return (
    <>
      <Row gap={6}>
        {[64, 64, 72, 80].map((w, i) => (
          <Bone key={i} w={w} h={32} r={16} />
        ))}
      </Row>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {Array.from({ length: 9 }, (_, i) => (
          <Row key={i} style={{ paddingVertical: 10 }}>
            <Bone w={18} h={12} />
            <Dot size={40} />
            <View style={{ flex: 1, gap: 7 }}>
              <Bone w="60%" h={12} />
              <Bone w="35%" h={9} />
            </View>
            <Bone w={40} h={16} />
          </Row>
        ))}
      </Card>
    </>
  );
}

/** When the page's cards vary (Player Watch, Games, Tracker): plain full-width blocks down the whole screen. */
function BlocksSkeleton() {
  const { height } = useWindowDimensions();
  const count = Math.ceil(height / 130);
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ height: 120, borderRadius: 14, backgroundColor: CARD }} />
      ))}
    </>
  );
}

/** Faint, see-through placeholders in the loading page's own layout, pulsing gently. */
export function PageSkeleton({ shape }: { shape: SkeletonShape }) {
  const v = useState(() => new Animated.Value(0.45))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.75, duration: 800, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.45, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View style={{ gap: 10, opacity: v }}>
      {shape === 'game' ? <GameSkeleton /> : shape === 'player' ? <PlayerSkeleton /> : shape === 'blocks' ? <BlocksSkeleton /> : <ListSkeleton />}
    </Animated.View>
  );
}
