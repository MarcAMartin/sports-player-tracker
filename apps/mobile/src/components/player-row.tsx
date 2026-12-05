import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { leagueLabel, type PlayerSummary } from '@player-radar/shared';
import { playerHref } from '@/lib/links';
import { palette } from '@/lib/theme';
import { Avatar } from './avatar';
import { FollowButton } from './follow-button';
import { T } from './text';

export function PlayerRow({ player, highlight }: { player: PlayerSummary; highlight?: string }) {
  return (
      <Pressable onPress={() => router.push(playerHref(player))} style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.surfaceRaised }]}>
        <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontWeight: '700' }} numberOfLines={1}>
            {highlightMatch(player.name, highlight)}
          </T>
          <T variant="small" numberOfLines={1}>
            {[player.position, player.jersey && `#${player.jersey}`, player.team?.abbreviation ?? player.team?.name, leagueLabel(player.league)]
              .filter(Boolean)
              .join(' · ')}
          </T>
        </View>
        <FollowButton player={player} compact />
      </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border },
});

/** Colour the part of the name that matches what was typed. */
function highlightMatch(name: string, q?: string) {
  const i = q ? name.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (!q || i < 0) return name;
  return (
    <>
      {name.slice(0, i)}
      <T style={{ fontWeight: '800', color: palette.accent }}>{name.slice(i, i + q.length)}</T>
      {name.slice(i + q.length)}
    </>
  );
}
