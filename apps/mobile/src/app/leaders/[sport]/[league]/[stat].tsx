import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import type { LeaderRow } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { PlayerRow } from '@/components/player-row';
import { Screen } from '@/components/screen';
import { ErrorState, s, Spinner, T } from '@/components/ui';
import { api } from '@/lib/api';
import { c } from '@/lib/theme';

/**
 * The league's top 25 for one stat tile on a player card. Every row opens that player and has the
 * Track button; the player whose card this came from sits at the bottom, set apart, when they rank lower.
 */
export default function LeadersScreen() {
  const { sport, league, stat, player, title } = useLocalSearchParams<{ sport: string; league: string; stat: string; player: string; title?: string }>();
  const board = useAsync(() => api.leaders({ sport, league, id: player }, stat), [sport, league, stat, player]);
  const b = board.data;

  const row = (r: LeaderRow, i: number, me: boolean) => (
    <PlayerRow
      key={r.player.id}
      player={r.player}
      style={[
        { borderTopWidth: i ? 1 : 0, borderTopColor: c.border },
        me && { backgroundColor: c.accentSoft, borderRadius: 10, borderTopColor: 'transparent' },
      ]}
      lead={
        <T size="xs" bold tone={me ? 'accent' : 'muted'} numberOfLines={1} style={{ width: 62 }}>
          {r.rankLabel}
        </T>
      }
      stat={
        <T bold="heavy" size="lg">
          {r.value}
        </T>
      }
    />
  );

  return (
    <>
      <Stack.Screen options={{ title: b?.displayName ?? title ?? 'Leaders' }} />
      {board.error ? (
        <ErrorState error={board.error} onRetry={board.reload} />
      ) : !b ? (
        <Spinner label="Loading leaders" />
      ) : (
        <Screen stacked onRefresh={async () => board.reload()}>
          <T size="sm" tone="muted">
            {[b.season, 'Top 25', `${b.total} ranked`].filter(Boolean).join(' · ')}
          </T>
          <View style={[s.card, { padding: 4, gap: 0 }]}>{b.rows.map((r, i) => row(r, i, r.player.id === player))}</View>
          {b.player && (
            <>
              <T tone="dim" style={{ textAlign: 'center', letterSpacing: 4 }}>
                ⋯
              </T>
              <View style={[s.card, { padding: 4, gap: 0, borderColor: c.accent }]}>{row(b.player, 0, true)}</View>
            </>
          )}
        </Screen>
      )}
    </>
  );
}
