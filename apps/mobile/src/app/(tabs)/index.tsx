import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { groupByDay } from '@player-radar/shared';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { Chips } from '@/components/chips';
import { Screen } from '@/components/screen';
import { Empty, ErrorView, Loading } from '@/components/states';
import { T } from '@/components/text';
import { TimelineItem } from '@/components/timeline-item';
import { api } from '@/lib/api';
import { palette } from '@/lib/theme';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'game', label: 'Games' },
  { key: 'news', label: 'News' },
];

export default function TimelineScreen() {
  const { entries, ready } = useWatchlist();
  const signature = entries.map((e) => `${e.league}:${e.id}`).join(',');
  const timeline = useAsync(() => api.timeline(), [signature], { keepPrevious: true });
  const [filter, setFilter] = useState('all');
  const { reload } = timeline;

  useEffect(() => {
    const id = setInterval(reload, 120_000);
    return () => clearInterval(id);
  }, [reload]);

  const events = (timeline.data ?? []).filter((e) => filter === 'all' || e.type === filter);

  return (
    <Screen title="Timeline" subtitle="Games and news from players you track" refreshing={timeline.loading && !!timeline.data} onRefresh={reload}>
      <Chips options={FILTERS} value={filter} onChange={setFilter} />
      {timeline.error && !timeline.data ? (
        <ErrorView error={timeline.error} onRetry={reload} />
      ) : !ready || (timeline.loading && !timeline.data) ? (
        <Loading label="Building your timeline" />
      ) : entries.length === 0 ? (
        <Empty title="Nothing here yet">
          <T variant="muted" style={{ textAlign: 'center' }}>
            Track a few players and their games and headlines will show up here.
          </T>
          <Pressable style={styles.cta} onPress={() => router.navigate('/tracker')}>
            <T style={{ color: palette.bg, fontWeight: '800' }}>Find players to track</T>
          </Pressable>
        </Empty>
      ) : events.length === 0 ? (
        <Empty title="No recent activity" />
      ) : (
        groupByDay(events).map((g) => (
          <View key={g.day} style={{ gap: 8 }}>
            <T variant="label" style={{ paddingHorizontal: 16 }}>
              {g.day}
            </T>
            <View style={styles.rail}>
              {g.items.map((e) => (
                <TimelineItem key={e.id} e={e} />
              ))}
            </View>
          </View>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rail: { gap: 8, borderLeftWidth: 2, borderLeftColor: palette.border, marginLeft: 20 },
  cta: { backgroundColor: palette.accent, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11 },
});
