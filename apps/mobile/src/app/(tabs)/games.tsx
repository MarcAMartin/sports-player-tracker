import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { LEAGUES, SPORT_EMOJI } from '@player-radar/shared';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { InjuryStrip } from '@/components/injury-strip';
import { ScoreCard, sortGames, trackedByTeam, trackedIn } from '@/components/score-card';
import { Screen } from '@/components/screen';
import { Button, Chip, Empty, ErrorState, LiveDot, Row, SectionTitle, T } from '@/components/ui';
import { LogoLoader } from '@/components/logo-loader';
import { RefreshNote } from '@/components/refresh-note';
import { api } from '@/lib/api';
import { leagueHref, ymd } from '@/lib/links';
import { PressLink } from '@/components/press-link';
import { setPref, usePref } from '@/lib/prefs';
import { c } from '@/lib/theme';
import { useRefresh } from '@/lib/use-refresh';

const LEAGUE_KEY = 'statline.games.league';
/** League order on the Games tab: the big four first, soccer last. */
const PRIORITY = ['nba', 'nfl', 'mlb', 'nhl', 'wnba', 'college-football', 'mens-college-basketball', 'womens-college-basketball', 'eng.1', 'usa.1'];
const ORDERED = [...LEAGUES].sort((a, b) => (PRIORITY.indexOf(a.key) + 1 || 99) - (PRIORITY.indexOf(b.key) + 1 || 99));

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const parseYmd = (s: string) => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));

/** Every game on a day, across leagues: pick a date, filter by league, tap for the box score. */
export default function Games() {
  const [today, setToday] = useState(() => midnight(new Date()));
  const [day, setDay] = useState(today);
  const league = usePref<string>(LEAGUE_KEY, '');
  const setLeague = (k: string) => setPref(LEAGUE_KEY, k);
  const { entries } = useWatchlist();

  useEffect(() => {
    const id = setInterval(() => setToday(midnight(new Date())), 60_000);
    return () => clearInterval(id);
  }, []);

  const gameDays = useAsync(() => api.gameDays(), [], { keepPrevious: true });
  const date = ymd(day);
  const board = useAsync(() => api.scoreboard(date), [date]);
  const games = useMemo(() => board.data ?? [], [board.data]);
  const isToday = day.getTime() === today.getTime();
  const anyLive = games.some((g) => g.state === 'in');
  const every = isToday ? (anyLive ? 30_000 : 120_000) : null;
  useRefresh(board.reload, every);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const g of games) m[g.league] = (m[g.league] ?? 0) + 1;
    return m;
  }, [games]);
  const days = gameDays.data;
  const soon = ymd(addDays(today, 14));
  // In season = plays on the picked day or within two weeks; off-season leagues go last.
  const chips = ORDERED.map((l) => ({ l, active: !!counts[l.key] || !!days?.[l.key]?.some((d) => d >= ymd(today) && d <= soon) || !days })).sort(
    (a, b) => Number(!a.active) - Number(!b.active),
  );

  // Switching sport goes back to today, or the sport's next game day when it has none today.
  const pickLeague = (key: string) => {
    setLeague(key);
    if (key === league) return;
    const next = key ? days?.[key]?.find((d) => d >= ymd(today)) : undefined;
    setDay(next ? parseYmd(next) : today);
  };
  // With a sport picked, the days it doesn't play are greyed out in the date strip.
  const playDays = league && days?.[league] ? new Set(days[league]) : undefined;

  // A remembered league with no games today opens on its next game day (once); otherwise fall back to All.
  const autoJumped = useRef(false);
  useEffect(() => {
    if (!league || !board.data || counts[league]) return;
    if (!autoJumped.current && date === ymd(today)) {
      if (!days) return;
      autoJumped.current = true;
      const next = days[league]?.find((d) => d > date && d <= soon);
      if (next) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time jump once the game days are in
        setDay(parseYmd(next));
        return;
      }
    }
    setPref(LEAGUE_KEY, '');
  }, [league, board.data, days, date, today, counts, soon]);

  const byTeam = useMemo(() => trackedByTeam(entries), [entries]);
  const shown = games.filter((g) => !league || g.league === league);
  const groups = ORDERED.map((l) => ({ league: l, games: sortGames(shown.filter((g) => g.league === l.key)) })).filter((x) => x.games.length);
  const liveCount = shown.filter((g) => g.state === 'in').length;
  const leagueKeys = groups.map((x) => x.league.key).join(',');
  const injuries = useAsync(() => (isToday && leagueKeys ? api.injuries(leagueKeys.split(',')) : Promise.resolve([])), [isToday, leagueKeys], {
    keepPrevious: true,
  });

  return (
    <Screen
      title={
        <T bold="heavy" size="xxl" numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: -0.5 }}>
          Games <T tone="muted" size="lg" bold>– Find Players To Track</T>
        </T>
      }
      onRefresh={board.refresh}
    >
      <DateStrip day={day} today={today} onPick={setDay} playDays={playDays} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label="All" count={games.length} active={league === ''} onPress={() => pickLeague('')} />
        {chips.map(({ l, active }) => {
          const has = !!counts[l.key];
          return (
            <Chip
              key={l.key}
              icon={SPORT_EMOJI[l.sport]}
              label={l.short}
              count={counts[l.key]}
              active={league === l.key}
              dim={!has}
              disabled={!has && !active && league !== l.key && !!board.data}
              onPress={() => pickLeague(l.key)}
            />
          );
        })}
      </ScrollView>

      {board.error && !board.data ? (
        <ErrorState error={board.error} onRetry={board.reload} />
      ) : board.loading && !board.data ? (
        <LogoLoader />
      ) : groups.length === 0 ? (
        <Empty title={`No ${league ? `${LEAGUES.find((l) => l.key === league)?.short ?? ''} ` : ''}games ${isToday ? 'today' : 'this day'}`}>
          <T tone="muted" size="sm">
            Try another day{league ? ' or another league' : ''}.
          </T>
          {league ? <Button title="Show all leagues" size="sm" onPress={() => setLeague('')} /> : null}
        </Empty>
      ) : (
        <>
          {liveCount > 0 && (
            <Row gap={6}>
              <LiveDot />
              <T tone="loss" bold size="sm">
                {liveCount} live now
              </T>
            </Row>
          )}
          {isToday && <RefreshNote interval={every} updatedAt={board.updatedAt} loading={board.loading && !!board.data} />}
          {groups.map(({ league: l, games: list }) => (
            <View key={l.key} style={{ gap: 8 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <SectionTitle>
                  {l.short} · {list.length}
                </SectionTitle>
                {/* Links to the league page. */}
                <Row gap={4} style={{ marginTop: 8 }}>
                  <PressLink href={leagueHref(l.key, 'schedule')} hitSlop={8}>
                    <T size="sm" style={{ color: c.text, fontWeight: '600' }}>
                      Schedule
                    </T>
                  </PressLink>
                  <T size="sm" style={{ color: c.text, fontWeight: '600' }}>
                    ·
                  </T>
                  <PressLink href={leagueHref(l.key, 'standings')} hitSlop={8}>
                    <T size="sm" style={{ color: c.text, fontWeight: '600' }}>
                      Standings
                    </T>
                  </PressLink>
                </Row>
              </Row>
              <InjuryStrip items={(injuries.data ?? []).filter((n) => n.league === l.key)} />
              {list.map((g) => (
                <ScoreCard key={g.id} g={g} tracked={trackedIn(g, byTeam)} />
              ))}
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

/** `playDays` (YYYYMMDD) greys out and disables the other days; the strip's two weeks either side of today are covered. */
function DateStrip({ day, today, onPick, playDays }: { day: Date; today: Date; onPick: (d: Date) => void; playDays?: Set<string> }) {
  const days = useMemo(() => Array.from({ length: 29 }, (_, i) => addDays(today, i - 14)), [today]);
  const ref = useRef<ScrollViewInstance>(null);
  const W = 62;
  const index = Math.round((day.getTime() - days[0].getTime()) / 86_400_000);
  useEffect(() => {
    if (index >= 0 && index < days.length) ref.current?.scrollTo({ x: Math.max(0, index * (W + 6) - 130), animated: true });
  }, [index, days.length]);
  const isToday = day.getTime() === today.getTime();
  return (
    <Row gap={6}>
      <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ flex: 1 }}>
        {days.map((d) => {
          const diff = Math.round((d.getTime() - today.getTime()) / 86_400_000);
          const top = diff === 0 ? 'Today' : diff === -1 ? 'Yest.' : diff === 1 ? 'Tmrw' : d.toLocaleDateString([], { weekday: 'short' });
          const active = d.getTime() === day.getTime();
          const off = !!playDays && !active && !playDays.has(ymd(d));
          return (
            <Pressable
              key={d.getTime()}
              onPress={() => onPick(d)}
              disabled={off}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled: off }}
              style={{
                opacity: off ? 0.35 : 1,
                width: W,
                paddingVertical: 6,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: active ? c.accentSoft : c.surface,
                borderWidth: 1,
                borderColor: active ? c.accent : diff === 0 ? c.accent2 : c.border,
              }}
            >
              <T size="sm" bold tone={active ? 'accent' : 'default'}>
                {top}
              </T>
              <T size="xs" tone="muted">
                {d.toLocaleDateString([], { month: 'short', day: 'numeric' })}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>
      {!isToday && <Button title="Today" size="sm" kind="ghost" onPress={() => onPick(today)} />}
    </Row>
  );
}
