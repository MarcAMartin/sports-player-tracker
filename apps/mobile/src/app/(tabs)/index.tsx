import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { playerKey, type PlayerSummary, type TimelineEvent, type TodayGame } from '@player-radar/shared';
import { useAsync, useAuth, useWatchlist } from '@player-radar/shared/react';
import { LeagueGroups, matchesPlayerFilter, PlayerFilterBar, shouldGroupByLeague, usePlayerFilter } from '@/components/player-filter';
import { PlayerTimeline, type PlayerGroup } from '@/components/player-timeline';
import { Screen } from '@/components/screen';
import { TodayCard } from '@/components/today-card';
import { TopGames } from '@/components/top-games';
import { Button, Empty, ErrorState, LiveDot, Row, SectionTitle, Spinner, T } from '@/components/ui';
import { RefreshNote } from '@/components/refresh-note';
import { RefreshShimmer } from '@/components/refresh-shimmer';
import { useRefresh } from '@/lib/use-refresh';
import { loadSnapshot, saveSnapshot } from '@/lib/watch-snapshot';
import { c } from '@/lib/theme';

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
    g.injury ??= e.injury;
    g.games.push(e);
  }
  const groups = [...map.values()];
  for (const g of groups) g.games.sort((a, b) => b.date.localeCompare(a.date));
  return groups;
}

/** Player Watch: the tracked players' live games first, then today / tomorrow, then recent games. */
export default function PlayerWatch() {
  const { entries: savedEntries, revision, ready, loadTimeline, loadToday } = useWatchlist();
  const owner = useAuth().user?.id ?? 'guest';
  // The last Player Watch this phone showed: painted at once on a cold launch, until fresh data arrives.
  const [snap] = useState(() => loadSnapshot(owner));
  const cached = snap?.owner === owner ? snap : undefined;
  const entries = ready || !cached ? savedEntries : cached.entries;
  const followed = useMemo(() => new Set(entries.map(playerKey)), [entries]);
  const isFollowing = (p: PlayerSummary) => followed.has(playerKey(p));
  // Player Watch always uses the compact rows; tapping a row opens the player's full card.
  const compact = true;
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
  const { filter, update, clear } = usePlayerFilter('watch');
  const timelineData = timeline.data ?? cached?.timeline;
  // A saved copy of today's games is only worth showing if it's from the last few hours.
  const todayData = today.data ?? (cached && Date.now() - cached.at < 6 * 3_600_000 ? cached.today : undefined);
  const allToday = (todayData ?? []).filter((g) => isFollowing(g.player));

  // Save what's on screen for the next launch (at most once a minute: live games refresh every 20 s).
  const savedAt = useRef(0);
  const savedToday = useRef(false);
  useEffect(() => {
    if (!ready || !timeline.data) return;
    if (Date.now() - savedAt.current < 60_000 && (savedToday.current || !today.data)) return;
    savedAt.current = Date.now();
    savedToday.current = !!today.data;
    saveSnapshot({ owner, at: Date.now(), entries: savedEntries, timeline: timeline.data, today: today.data });
  }, [ready, owner, savedEntries, timeline.data, today.data]);
  const anyLive = allToday.some((g) => g.state === 'in');
  // The filter (remembered) narrows every section; the header counts stay for everyone.
  const todayGames = allToday.filter((g) => matchesPlayerFilter(filter, g.player));

  // Live box scores and fantasy points refresh every 20 s while someone is playing (2 min otherwise),
  // and right away when the app comes back to the foreground.
  const every = anyLive ? 20_000 : 120_000;
  useRefresh(today.reload, every);
  useRefresh(timeline.reload, 120_000);

  const allGroups = useMemo(() => groupByPlayer(entries, timelineData ?? []), [entries, timelineData]);
  const groups = allGroups.filter((g) => matchesPlayerFilter(filter, g.player));
  const live = todayGames.filter((g) => g.state === 'in');
  const finals = todayGames.filter((g) => g.state === 'post');
  const upcoming = todayGames.filter((g) => g.state === 'pre');
  const later = upcoming.filter((g) => new Date(g.date) < win.tomorrow);
  const tomorrow = upcoming.filter((g) => new Date(g.date) >= win.tomorrow);
  const playingToday = new Set(
    allToday.filter((g) => g.state === 'in' || (new Date(g.date) >= win.start && new Date(g.date) < win.tomorrow)).map((g) => playerKey(g.player)),
  ).size;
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

  const grouped = shouldGroupByLeague(filter, false);
  const cardsOf = (list: TodayGame[]) => (
    <LeagueGroups items={list} league={(g) => g.player.league} group={grouped} order={filter.leagues} render={(g) => <TodayCard key={g.id} g={g} compact={compact} />} />
  );

  // Pull to refresh keeps the spinner up until both requests are back.
  const refresh = () => Promise.all([today.refresh(), timeline.refresh()]);
  // Refreshing what's already on screen: either fresh data being re-fetched, or (on a cold launch)
  // the saved copy from last time while the first requests are out.
  const refreshing = (today.loading && !!todayData) || (timeline.loading && !!timelineData);
  // Only the saved copy gets the shimmering outlines: routine 20 s refreshes just update the note.
  const stale = (today.loading && !today.data && !!todayData) || (timeline.loading && !timeline.data && !!timelineData);
  const note = (
    <RefreshNote interval={every} updatedAt={today.updatedAt ?? (todayData ? cached?.at : undefined)} loading={refreshing} />
  );

  return (
    <Screen
      title="Player Watch"
      subtitle={entries.length ? `${entries.length} player${entries.length === 1 ? '' : 's'} · live games first` : undefined}
      right={entries.length > 0 ? <PlayingToday count={playingToday} live={anyLive} /> : undefined}
      onRefresh={refresh}
    >
      {timeline.error && !timelineData ? (
        <ErrorState error={timeline.error} onRetry={timeline.reload} />
      ) : !timelineData && (!ready || timeline.loading) ? (
        <Spinner label="Loading your players" shape="blocks" inScreen />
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
        <RefreshShimmer active={stale}>
          {entries.length > 1 && (
            <PlayerFilterBar screen="watch" players={allGroups.map((g) => g.player)} filter={filter} update={update} clear={clear} shown={groups.length} sort={false} />
          )}
          {live.length === 0 && note}
          {groups.length === 0 && (
            <Empty title="No players match">
              <Button title="Clear filters" size="sm" kind="ghost" onPress={clear} />
            </Empty>
          )}
          {live.length > 0 && (
            <Section title="Live now" live right={note}>
              {cardsOf(live)}
            </Section>
          )}
          {later.length > 0 && (
            <Section title="Later today">
              {cardsOf(later)}
            </Section>
          )}
          {tomorrow.length > 0 && (
            <Section title={`Tomorrow · ${win.tomorrow.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`}>
              {cardsOf(tomorrow)}
            </Section>
          )}
          {shown.length > 0 && (
          <Section title={todayGames.length ? 'Recent games' : 'Your players'}>
            <LeagueGroups
              items={shown}
              league={(g) => g.player.league}
              group={grouped}
              order={filter.leagues}
              render={(g) => {
                const k = playerKey(g.player);
                return <PlayerTimeline key={k} group={g} finals={finalsByPlayer.get(k) ?? []} live={liveByPlayer.has(k)} liveGame={liveByPlayer.get(k)} compact={compact} />;
              }}
            />
          </Section>
          )}
        </RefreshShimmer>
      )}
    </Screen>
  );
}

function Section({ title, live, right, children }: { title: string; live?: boolean; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      {right ? (
        <View style={{ gap: 2 }}>
          <SectionTitle live={live}>{title}</SectionTitle>
          {right}
        </View>
      ) : (
        <SectionTitle live={live}>{title}</SectionTitle>
      )}
      {children}
    </View>
  );
}

/** "3 playing today" in the header, with a live dot while any of them is in a game. */
function PlayingToday({ count, live }: { count: number; live: boolean }) {
  return (
    <Row gap={6} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: live ? 'rgba(255,92,122,0.45)' : c.hairline }}>
      {live && <LiveDot />}
      <T size="sm" bold tone={count ? 'default' : 'muted'}>
        {count ? `${count} playing today` : 'No games today'}
      </T>
    </Row>
  );
}
