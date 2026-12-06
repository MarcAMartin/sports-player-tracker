import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { topGames } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { api } from '@/lib/api';
import { ymd } from '@/lib/links';
import { useRefresh } from '@/lib/use-refresh';
import { ScoreCard } from './score-card';
import { Row, SectionTitle, T } from './ui';

/** Today's most watchable games, for Player Watch while nobody is tracked yet (as on the website). */
export function TopGames() {
  const board = useAsync(() => api.scoreboard(ymd(new Date())), [], { keepPrevious: true });
  const top = topGames(board.data ?? []);
  useRefresh(board.reload, top.some((g) => g.state === 'in') ? 30_000 : 120_000);
  if (board.error || (board.data && top.length === 0)) return null;
  return (
    <View style={{ gap: 8 }}>
      <Row>
        <View style={{ flex: 1 }}>
          <SectionTitle>Top games today</SectionTitle>
        </View>
        <Pressable onPress={() => router.push('/games')} hitSlop={8}>
          <T size="sm" tone="accent" bold>
            All games →
          </T>
        </Pressable>
      </Row>
      {!board.data ? (
        <T size="sm" tone="muted">
          Loading today&apos;s games…
        </T>
      ) : (
        top.map((g) => <ScoreCard key={g.id} g={g} showLeague />)
      )}
    </View>
  );
}
