import { Link } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { timeAgo, type InjuryItem } from '@player-radar/shared';
import { playerHref } from '@/lib/links';
import { c } from '@/lib/theme';
import { Avatar } from './avatar';
import { FollowButton } from './follow-button';
import { T } from './ui';

/** A league's latest injury reports in one sideways-scrolling row. */
export function InjuryStrip({ items }: { items: InjuryItem[] }) {
  if (!items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 4 }} accessibilityLabel="Injury report">
      {items.map(({ id, player, injury }) => {
        const where = [injury.side, injury.type].filter(Boolean).join(' ');
        const color = injury.severity === 'out' ? c.loss : c.warn;
        return (
          <Link key={id} href={playerHref(player)} asChild>
            <Pressable
              style={({ pressed }) => ({
                width: 250,
                flexDirection: 'row',
                gap: 8,
                padding: 9,
                borderRadius: 12,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
                borderLeftWidth: 3,
                borderLeftColor: color,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Avatar name={player.name} src={player.headshot} size={36} />
              <View style={{ flex: 1, gap: 1 }}>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <T bold size="sm" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {player.shortName ?? player.name}
                  </T>
                  <T size="xs" bold style={{ color }}>
                    {injury.status}
                  </T>
                </View>
                <T size="xs" tone="muted" numberOfLines={1}>
                  {[player.team?.abbreviation, player.position, where].filter(Boolean).join(' · ')}
                  {injury.date ? ` · ${timeAgo(injury.date)}` : ''}
                </T>
                {injury.note ? (
                  <T size="xs" tone="dim" numberOfLines={2}>
                    {injury.note}
                  </T>
                ) : null}
              </View>
              <FollowButton player={player} compact />
            </Pressable>
          </Link>
        );
      })}
    </ScrollView>
  );
}
