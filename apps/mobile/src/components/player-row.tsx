import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { leagueLabel, type PlayerSummary } from '@player-radar/shared';
import { playerHref } from '@/lib/links';
import { palette } from '@/lib/theme';
import { Avatar } from './avatar';
import { FollowButton } from './follow-button';
import { T } from './text';

export function PlayerRow({ player }: { player: PlayerSummary }) {
  return (
      <Pressable onPress={() => router.push(playerHref(player))} style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.surfaceRaised }]}>
        <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontWeight: '700' }} numberOfLines={1}>
            {player.name}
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
