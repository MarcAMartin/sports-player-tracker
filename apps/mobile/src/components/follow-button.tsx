import * as Haptics from 'expo-haptics';
import { Platform, Pressable, Text } from 'react-native';
import type { PlayerSummary } from '@player-radar/shared';
import { useWatchlist } from '@player-radar/shared/react';
import { c } from '@/lib/theme';

export function FollowButton({ player, compact = false }: { player: PlayerSummary; compact?: boolean }) {
  const { isFollowing, toggle } = useWatchlist();
  const following = isFollowing(player);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={following ? `Stop tracking ${player.name}` : `Track ${player.name}`}
      accessibilityState={{ selected: following }}
      hitSlop={8}
      onPress={() => {
        if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
        void toggle(player);
      }}
      style={({ pressed }) => ({
        minWidth: compact ? 30 : 96,
        height: compact ? 30 : 38,
        paddingHorizontal: compact ? 0 : 14,
        borderRadius: compact ? 15 : 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: following ? 'rgba(74,134,255,0.14)' : c.accent,
        borderWidth: 1,
        borderColor: following ? 'rgba(74,134,255,0.5)' : c.accent,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: following ? c.accent : c.onAccent, fontWeight: '800', fontSize: compact ? 15 : 13.5 }}>
        {following ? (compact ? '✓' : '✓ Tracking') : compact ? '+' : '+ Track'}
      </Text>
    </Pressable>
  );
}
