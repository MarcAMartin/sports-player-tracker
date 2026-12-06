import * as Haptics from 'expo-haptics';
import { Alert, Platform, Pressable, Text } from 'react-native';
import type { PlayerSummary } from '@player-radar/shared';
import { useWatchlist } from '@player-radar/shared/react';
import { c } from '@/lib/theme';

/** Asks before removing a player from the watchlist (Player Watch's ✕ button and long-press). */
export function useUntrack() {
  const { isFollowing, toggle } = useWatchlist();
  return (player: PlayerSummary) => {
    if (!isFollowing(player)) return;
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Alert.alert(`Stop tracking ${player.name}?`, 'Their games will no longer show on Player Watch. You can track them again any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop tracking', style: 'destructive', onPress: () => void toggle(player) },
    ]);
  };
}

/** A small ✕ that removes the player from the watchlist after a confirm. */
export function UntrackButton({ player }: { player: PlayerSummary }) {
  const untrack = useUntrack();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Stop tracking ${player.name}`}
      hitSlop={8}
      onPress={() => untrack(player)}
      style={({ pressed }) => ({
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.surfaceRaised,
        borderWidth: 1,
        borderColor: c.border,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: '800', marginTop: -1 }}>✕</Text>
    </Pressable>
  );
}
