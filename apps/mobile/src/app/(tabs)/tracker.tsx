import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { LEAGUES } from '@player-radar/shared';
import { useAsync, usePlayerSearch, useWatchlist } from '@player-radar/shared/react';
import { Chips } from '@/components/chips';
import { FeedCard } from '@/components/feed-card';
import { PlayerRow } from '@/components/player-row';
import { Screen } from '@/components/screen';
import { Empty, ErrorView, Loading } from '@/components/states';
import { T } from '@/components/text';
import { api } from '@/lib/api';
import { palette } from '@/lib/theme';

const LEAGUE_OPTIONS = [{ key: '', label: 'All' }, ...LEAGUES.map((l) => ({ key: l.key, label: l.short }))];

export default function TrackerScreen() {
  const { entries, ready } = useWatchlist();
  const [text, setText] = useState('');
  const [league, setLeague] = useState('');
  const search = usePlayerSearch(api, text, league);
  const searching = text.trim().length >= 2;

  const signature = entries.map((e) => `${e.league}:${e.id}`).join(',');
  const feed = useAsync(() => api.feed(), [signature], { keepPrevious: true });
  const { reload } = feed;

  useEffect(() => {
    const id = setInterval(reload, 120_000);
    return () => clearInterval(id);
  }, [reload]);

  return (
    <Screen
      title="Tracker"
      subtitle={entries.length ? `Tracking ${entries.length} player${entries.length === 1 ? '' : 's'}` : 'Search to start tracking players'}
      refreshing={!searching && feed.loading && !!feed.data}
      onRefresh={searching ? undefined : reload}>
      <View style={styles.searchWrap}>
        <T style={styles.icon}>⌕</T>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Add a player: start typing a name"
          placeholderTextColor={palette.textDim}
          style={styles.input}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {search.loading && <ActivityIndicator color={palette.accent} />}
      </View>

      {searching ? (
        <>
          <Chips options={LEAGUE_OPTIONS} value={league} onChange={setLeague} />
          {search.error ? (
            <ErrorView error={search.error} />
          ) : search.results.length === 0 ? (
            <T variant="muted" style={{ paddingHorizontal: 16 }}>
              {search.loading || search.query !== text.trim() ? 'Searching…' : `No players match “${text.trim()}”`}
            </T>
          ) : (
            <View>
              {search.results.slice(0, 15).map((p) => (
                <PlayerRow key={`${p.league}:${p.id}`} player={p} highlight={text.trim()} />
              ))}
            </View>
          )}
        </>
      ) : (
        <>
          {feed.error && !feed.data ? (
            <ErrorView error={feed.error} onRetry={reload} />
          ) : !ready || (feed.loading && !feed.data) ? (
            <Loading label="Scanning" />
          ) : feed.data?.length ? (
            feed.data.map((card) => <FeedCard key={`${card.player.league}:${card.player.id}`} card={card} />)
          ) : (
            <Empty title="You're not tracking anyone yet">
              <T variant="muted" style={{ textAlign: 'center' }}>
                Type a name above — LeBron, Mahomes, Ohtani, Caitlin Clark… — and tap + to track.
              </T>
            </Empty>
          )}
          <Pressable onPress={() => router.push('/browse')} style={styles.browse}>
            <T style={{ color: palette.accent, fontWeight: '700' }}>Browse teams & rosters →</T>
          </Pressable>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 14,
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 14,
  },
  icon: { color: palette.textMuted, fontSize: 20 },
  input: { flex: 1, paddingVertical: 14, color: palette.text, fontSize: 17 },
  browse: { alignItems: 'center', padding: 12 },
});
