import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { playerKey, type PlayerSummary, type TimelineEvent, type TodayGame } from '@player-radar/shared';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { PlayerTimeline, type PlayerGroup } from '@/components/player-timeline';
import { Screen } from '@/components/screen';
import { TodayCard } from '@/components/today-card';
import { TopGames } from '@/components/top-games';
import { Button, Empty, ErrorState, SectionTitle, Skeleton, T } from '@/components/ui';
import { ViewToggle } from '@/components/view-toggle';
import { useViewMode } from '@/lib/prefs';
import { useRefresh } from '@/lib/use-refresh';

const RECENT_FINALS_MS = 18 * 60 * 60 * 1000;

function localWindow(d: Date) {
  const at = (days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  return { start: at(0), tomorrow: at(1), end: at(2) };
}

function groupByPlayer(entries: PlayerSummary[], events: TimelineEvent[]): PlayerGroup[] {
  const map = new Map<string, PlayerGroup>(entries.map((p) => [playerKey(p), { player: p, games: [] }]));
  for (const e of events) {
    const g = map.get(playerKey(e.player));
    if (!g) continue;
    g.player = e.player;
    g.games.push(e);
  }
  const groups = [...map.values()];
  for (const g of groups) g.games.sort((a, b) => b.date.localeCompare(a.date));
  return groups;
}

/** Player Watch: the tracked players' live games first, then today / tomorrow, then recent games. */
export default function PlayerWatch() {
  const { entries, revision, ready, loadTimeline, loadToday, isFollowing } = useWatchlist();
  const compact = useViewMode() === 'list';
  const timeline = useAsync(() => loadTimeline(), [revision], { keepPrevious: true });

  const [dayKey, setDayKey] = useState(() => new Date().toDateString());
  useEffect(() => {
    const id = setInterval(() => setDayKey(new Date().toDateString()), 60_000);
    return () => clearInterval(id);
  }, []);
  const win = useMemo(() => localWindow(new Date(dayKey)), [dayKey]);
  const today = useAsync(
    () => loadToday({ from: new Date(Date.now() - RECENT_FINALS_MS).toISOString(), to: win.end.toISOString() }),
    [revision, dayKey],
    { keepPrevious: true },
  );
  const todayGames = (today.data ?? []).filter((g) => isFollowing(g.player));
  const anyLive = todayGames.some((g) => g.state === 'in');

  // Live box scores and fantasy points refresh every 20 s while someone is playing (2 min otherwise),
  // and right away when the app comes back to the foreground.
  useRefresh(today.reload, anyLive ? 20_000 : 120_000);
  useRefresh(timeline.reload, 120_000);

  const groups = useMemo(() => groupByPlayer(entries, timeline.data ?? []), [entries, timeline.data]);
  const live = todayGames.filter((g) => g.state === 'in');
  const finals = todayGames.filter((g) => g.state === 'post');
  const upcoming = todayGames.filter((g) => g.state === 'pre');
  const later = upcoming.filter((g) => new Date(g.date) < win.tomorrow);
  const tomorrow = upcoming.filter((g) => new Date(g.date) >= win.tomorrow);
  const liveByPlayer = new Map(live.map((g) => [playerKey(g.player), g]));
  const finalsByPlayer = new Map<string, TodayGame[]>();
  for (const g of [...finals].sort((a, b) => b.date.localeCompare(a.date))) {
    const k = playerKey(g.player);
    finalsByPlayer.set(k, [...(finalsByPlayer.get(k) ?? []), g]);
  }
  const lastPlayed = (g: PlayerGroup) =>
    Math.max(Date.parse(finalsByPlayer.get(playerKey(g.player))?.[0]?.date ?? '') || 0, Date.parse(g.games[0]?.date ?? '') || 0);
  const shown = [...groups].sort(
    (a, b) => Number(liveByPlayer.has(playerKey(b.player))) - Number(liveByPlayer.has(playerKey(a.player))) || lastPlayed(b) - lastPlayed(a),
  );

  const refresh = async () => {
    today.reload();
    timeline.reload();
  };

  return (
    <Screen
      title="Player Watch"
      subtitle={entries.length ? `${entries.length} player${entries.length === 1 ? '' : 's'} · live games first` : undefined}
      right={entries.length > 0 ? <ViewToggle /> : undefined}
      onRefresh={refresh}
    >
      {timeline.error && !timeline.data ? (
        <ErrorState error={timeline.error} onRetry={timeline.reload} />
      ) : !ready || (timeline.loading && !timeline.data) ? (
        <Skeleton count={4} />
      ) : entries.length === 0 ? (
        <>
          <Empty title="Track a few players to fill this page">
            <T tone="muted" size="sm" style={{ textAlign: 'center' }}>
              Every game they play shows up here with their stat line, live.
            </T>
            <Button title="Find players to track" kind="primary" onPress={() => router.push("/tracker")} />
            <Button title="Browse today's games" kind="ghost" onPress={() => router.push("/games")} />
          </Empty>
          <TopGames />
        </>
      ) : (
        <>
          {live.length > 0 && (
            <Section title="Live now" live>
              {live.map((g) => (
                <TodayCard key={g.id} g={g} compact={compact} />
              ))}
            </Section>
          )}
          {later.length > 0 && (
            <Section title="Later today">
              {later.map((g) => (
                <TodayCard key={g.id} g={g} compact={compact} />
              ))}
            </Section>
          )}
          {tomorrow.length > 0 && (
            <Section title={`Tomorrow · ${win.tomorrow.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`}>
              {tomorrow.map((g) => (
                <TodayCard key={g.id} g={g} compact={compact} />
              ))}
            </Section>
          )}
          <Section title={todayGames.length ? 'Recent games' : 'Your players'}>
            {shown.map((g) => {
              const k = playerKey(g.player);
              return (
                <PlayerTimeline key={k} group={g} finals={finalsByPlayer.get(k) ?? []} live={liveByPlayer.has(k)} liveGame={liveByPlayer.get(k)} compact={compact} />
              );
            })}
          </Section>
        </>
      )}
    </Screen>
  );
}

function Section({ title, live, children }: { title: string; live?: boolean; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle live={live}>{title}</SectionTitle>
      {children}
    </View>
  );
}
