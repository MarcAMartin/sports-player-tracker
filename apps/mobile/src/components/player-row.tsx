import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { leagueLabel, type PlayerSummary } from '@player-radar/shared';
import { playerHref } from '@/lib/links';
import { Avatar } from './avatar';
import { FollowButton } from './follow-button';
import { PressLink } from './press-link';
import { Row, T } from './ui';

/**
 * A player you can open and track: photo, name, position · team · league, and the + Track button.
 * `lead` sits before the photo (a rank), `stat` before the button, `detail` on a third line (e.g. the week's stats).
 */
export function PlayerRow({
  player,
  lead,
  stat,
  detail,
  style,
}: {
  player: PlayerSummary;
  lead?: ReactNode;
  stat?: ReactNode;
  detail?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Row style={[{ padding: 8 }, style]}>
      <PressLink
        href={playerHref(player)}
        accessibilityLabel={player.name}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.6 : 1 })}
      >
        {lead}
        <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={36} />
        <View style={{ flex: 1 }}>
          <T bold numberOfLines={1}>
            {player.name}
          </T>
          <T size="xs" tone="muted" numberOfLines={1}>
            {[player.position, player.team?.abbreviation ?? player.team?.name, leagueLabel(player.league)].filter(Boolean).join(' · ')}
          </T>
          {detail}
        </View>
        {stat}
      </PressLink>
      <FollowButton player={player} compact />
    </Row>
  );
}
