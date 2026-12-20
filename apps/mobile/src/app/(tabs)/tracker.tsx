import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { playerKey } from '@player-radar/shared';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { FeedCard } from '@/components/feed-card';
import { PlayerSearch } from '@/components/player-search';
import { Screen } from '@/components/screen';
import { TopGames } from '@/components/top-games';
import { ScannerButton } from '@/components/scanner-button';
import { TrendingButton } from '@/components/trending-button';
import { LeagueGroups, matchesPlayerFilter, PlayerFilterBar, shouldGroupByLeague, sortPlayers, usePlayerFilter } from '@/components/player-filter';
import { Button, Empty, ErrorState, LiveDot, Row, s, Spinner, T } from '@/components/ui';
import { ViewToggle } from '@/components/view-toggle';
import { useScannerTab, useViewMode } from '@/lib/prefs';
import { useRefresh } from '@/lib/use-refresh';

/** Search + track players, and one card per tracked player. */
export default function Tracker() {
  const { entries, revision, ready, mode, loadFeed, isFollowing } = useWatchlist();
  const feed = useAsync(() => loadFeed(), [revision], { keepPrevious: true });
  const compact = useViewMode() === 'list';
  // The scanner sits in the tab bar instead when Settings says so.
  const scannerTab = useScannerTab();
  const { filter, update, clear } = usePlayerFilter('tracker');
  const order = new Map(entries.map((e, i) => [playerKey(e), i]));
  const tracked = (feed.data ?? [])
    .filter((x) => isFollowing(x.player))
    .sort((a, b) => (order.get(playerKey(a.player)) ?? 0) - (order.get(playerKey(b.player)) ?? 0));
  // Players in a game right now go to the top (the chosen sort still applies within each part).
  const isLive = (x: { game?: { state?: string } }) => x.game?.state === 'in';
  const cards = sortPlayers(
    tracked.filter((x) => matchesPlayerFilter(filter, x.player)),
    filter.sort,
  ).sort((a, b) => Number(isLive(b)) - Number(isLive(a)));
  const liveCount = tracked.filter(isLive).length;
  const anyLive = liveCount > 0;
  const every = anyLive ? 30_000 : 120_000;
  useRefresh(feed.reload, every);

  return (
    <Screen
      title={ready && entries.length === 0 ? 'Add Player' : 'Tracker'}
      subtitle={
        entries.length ? (
          /* How many are in a game right now, under the title; tapping opens Player Watch, where their live stat lines are. */
          liveCount > 0 ? (
            <Row>
              <Pressable
                onPress={() => router.navigate('/')}
                accessibilityRole="link"
                accessibilityLabel={`${liveCount} playing now. Open Player Watch`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,92,122,0.45)', opacity: pressed ? 0.6 : 1 })}
              >
                <LiveDot />
                <T size="sm" bold tone="loss">
                  {liveCount} live now ›
                </T>
              </Pressable>
            </Row>
          ) : undefined
        ) : (
          'Search for athletes to start tracking them.'
        )
      }
      right={
        <Row gap={6}>
          {!scannerTab && <ScannerButton />}
          <TrendingButton />
        </Row>
      }
      onRefresh={feed.refresh}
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

      {/* Compact/Full sits at the right of the Filter row (or alone, on the right, with a single tracked player). */}
      {tracked.length > 1 ? (
        <PlayerFilterBar
          screen="tracker"
          players={tracked.map((x) => x.player)}
          filter={filter}
          update={update}
          clear={clear}
          shown={cards.length}
          beside={<ViewToggle />}
        />
      ) : (
        tracked.length === 1 && <View style={{ alignSelf: 'flex-end' }}><ViewToggle /></View>
      )}

      {entries.length > 0 && (
        <T tone="muted" size="sm">
          Tracking {entries.length} player{entries.length === 1 ? '' : 's'}
        </T>
      )}

      {feed.error && !feed.data ? (
        <ErrorState error={feed.error} onRetry={feed.reload} />
      ) : !ready || (feed.loading && !feed.data && entries.length > 0) ? (
        <Spinner label="Loading your players" shape="blocks" inScreen />
      ) : cards.length > 0 ? (
        <LeagueGroups
          items={cards}
          league={(card) => card.player.league}
          group={shouldGroupByLeague(filter)}
          order={filter.leagues}
          render={(card) => <FeedCard key={playerKey(card.player)} card={card} compact={compact} />}
        />
      ) : tracked.length > 0 ? (
        <Empty title="No players match">
          <Button title="Clear filters" size="sm" kind="ghost" onPress={clear} />
        </Empty>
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
