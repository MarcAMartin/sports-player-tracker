import * as Haptics from 'expo-haptics';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';
import type { PlayerSummary } from '@player-radar/shared';
import { useWatchlist } from '@player-radar/shared/react';
import { palette } from '@/lib/theme';

export function FollowButton({ player, compact = false }: { player: PlayerSummary; compact?: boolean }) {
  const { isFollowing, toggle } = useWatchlist();
  const on = isFollowing(player);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? `Stop tracking ${player.name}` : `Track ${player.name}`}
      hitSlop={8}
      onPress={() => {
        if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        toggle(player);
      }}
      style={({ pressed }) => [styles.btn, compact && styles.compact, on && styles.on, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.text, on && styles.textOn]}>{on ? (compact ? '✓' : '✓ On radar') : compact ? '+' : '+ Track'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { borderWidth: 1, borderColor: palette.accent, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  compact: { width: 36, height: 36, paddingHorizontal: 0, paddingVertical: 0 },
  on: { backgroundColor: palette.accent },
  text: { color: palette.accent, fontWeight: '800', fontSize: 15 },
  textOn: { color: palette.bg },
});
