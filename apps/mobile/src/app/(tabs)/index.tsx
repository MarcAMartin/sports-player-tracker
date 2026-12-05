import { Link } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { FeedCard } from '@/components/feed-card';
import { Screen } from '@/components/screen';
import { Empty, ErrorView, Loading } from '@/components/states';
import { T } from '@/components/text';
import { api } from '@/lib/api';
import { palette } from '@/lib/theme';

const SUGGESTIONS = ['LeBron James', 'Patrick Mahomes', 'Shohei Ohtani', 'Connor McDavid', 'Caitlin Clark', 'Lionel Messi'];

export default function RadarScreen() {
  const { entries, ready } = useWatchlist();
  const signature = entries.map((e) => `${e.league}:${e.id}`).join(',');
  const feed = useAsync(() => api.feed(), [signature], { keepPrevious: true });
  const { reload } = feed;

  useEffect(() => {
    const id = setInterval(reload, 120_000);
    return () => clearInterval(id);
  }, [reload]);

  return (
    <Screen
      title="Your Radar"
      subtitle={entries.length ? `Tracking ${entries.length} player${entries.length === 1 ? '' : 's'}` : 'Players you track show up here'}
      refreshing={feed.loading && !!feed.data}
      onRefresh={reload}>
      {feed.error && !feed.data ? (
        <ErrorView error={feed.error} onRetry={reload} />
      ) : !ready || (feed.loading && !feed.data) ? (
        <Loading label="Scanning" />
      ) : feed.data?.length ? (
        feed.data.map((card) => <FeedCard key={`${card.player.league}:${card.player.id}`} card={card} />)
      ) : (
        <Empty title="Your radar is empty">
          <T variant="muted" style={{ textAlign: 'center' }}>
            Search for an athlete and tap + to track them. Try:
          </T>
          <View style={styles.suggestions}>
            {SUGGESTIONS.map((s) => (
              <Link key={s} href={{ pathname: '/search', params: { q: s } }} asChild>
                <Pressable style={styles.chip}>
                  <T variant="small" style={{ color: palette.text, fontWeight: '600' }}>
                    {s}
                  </T>
                </Pressable>
              </Link>
            ))}
          </View>
        </Empty>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface },
});
