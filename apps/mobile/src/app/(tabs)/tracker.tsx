import { router } from 'expo-router';
import { View } from 'react-native';
import { playerKey } from '@player-radar/shared';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { FeedCard } from '@/components/feed-card';
import { PlayerSearch } from '@/components/player-search';
import { Screen } from '@/components/screen';
import { TopGames } from '@/components/top-games';
import { Button, Empty, ErrorState, Skeleton, T, s } from '@/components/ui';
import { ViewToggle } from '@/components/view-toggle';
import { useViewMode } from '@/lib/prefs';
import { useRefresh } from '@/lib/use-refresh';

/** Search + track players, and one card per tracked player. */
export default function Tracker() {
  const { entries, revision, ready, mode, loadFeed, isFollowing } = useWatchlist();
  const feed = useAsync(() => loadFeed(), [revision], { keepPrevious: true });
  const compact = useViewMode() === 'list';
  useRefresh(feed.reload, 120_000);
  const order = new Map(entries.map((e, i) => [playerKey(e), i]));
  const cards = (feed.data ?? [])
    .filter((x) => isFollowing(x.player))
    .sort((a, b) => (order.get(playerKey(a.player)) ?? 0) - (order.get(playerKey(b.player)) ?? 0));

  return (
    <Screen
      title={ready && entries.length === 0 ? 'Add Player' : 'Tracker'}
      subtitle={entries.length ? `Tracking ${entries.length} player${entries.length === 1 ? '' : 's'}` : 'Search for athletes to start tracking them.'}
      right={entries.length > 0 ? <ViewToggle /> : undefined}
      onRefresh={async () => feed.reload()}
    >
      <PlayerSearch />

      {mode === 'local' && entries.length > 0 && (
        <View style={[s.card, { gap: 8 }]}>
          <T size="sm" tone="muted">
            You&apos;re browsing as a guest, so tracked players are saved on this phone only.
          </T>
          <Button title="Create account to keep them" kind="primary" size="sm" onPress={() => router.push("/login")} />
        </View>
      )}

      {feed.error && !feed.data ? (
        <ErrorState error={feed.error} onRetry={feed.reload} />
      ) : !ready || (feed.loading && !feed.data && entries.length > 0) ? (
        <Skeleton />
      ) : cards.length > 0 ? (
        cards.map((card) => <FeedCard key={playerKey(card.player)} card={card} compact={compact} />)
      ) : (
        <>
          <Empty title="You're not tracking anyone yet">
            <T tone="muted" size="sm" style={{ textAlign: 'center' }}>
              Type a name above and tap + to track. Or open a game below and track players from its box score.
            </T>
          </Empty>
          <TopGames />
        </>
      )}
    </Screen>
  );
}
