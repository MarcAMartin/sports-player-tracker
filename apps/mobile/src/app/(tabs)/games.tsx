import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { LEAGUES, SPORT_EMOJI, hasConferences, orderLeagues, type ScoreboardGame } from '@player-radar/shared';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { InjuryStrip } from '@/components/injury-strip';
import { ScoreCard, sortGames, trackedByTeam, trackedIn } from '@/components/score-card';
import { Screen } from '@/components/screen';
import { Button, Chip, Empty, ErrorState, LiveDot, Row, s, SectionTitle, Spinner, T } from '@/components/ui';
import { FilterIcon } from '@/components/icons';
import { RefreshNote } from '@/components/refresh-note';
import { api } from '@/lib/api';
import { leagueHref, ymd } from '@/lib/links';
import { PressLink } from '@/components/press-link';
import { setPref, usePref } from '@/lib/prefs';
import { c } from '@/lib/theme';
import { useRefresh } from '@/lib/use-refresh';
import { LeagueSettings, useHiddenLeagues, useLeagueOrder } from '@/components/league-settings';

const LEAGUE_KEY = 'statline.games.league';
/** League order on the Games tab: the big four first, soccer last. */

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
  // Leagues turned off with the cog don't show up anywhere on this tab.
  const hidden = useHiddenLeagues();
  const hiddenKey = hidden.join(',');
  const order = useLeagueOrder();
  const orderKey = order.join(',');
  // Every league in the viewer's order (cog), then the ones they left on.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the joined strings (new arrays every render)
  const ordered = useMemo(() => orderLeagues(order), [orderKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const visible = useMemo(() => ordered.filter((l) => !hidden.includes(l.key)), [ordered, hiddenKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const games = useMemo(() => (board.data ?? []).filter((g) => !hidden.includes(g.league)), [board.data, hiddenKey]);
  useEffect(() => {
    if (league && hidden.includes(league)) setLeague('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenKey, league]);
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
  const chips = visible.map((l) => ({ l, active: !!counts[l.key] || !!days?.[l.key]?.some((d) => d >= ymd(today) && d <= soon) || !days })).sort(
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
  // College: conference names (from the standings) tag each card, and a picked college league filters by conference or the Top 25.
  const colleges = useMemo(() => [...new Set(games.filter((g) => hasConferences(g.league) && (!league || g.league === league)).map((g) => g.league))].sort().join(','), [games, league]);
  const confTables = useAsync(
    () => (colleges ? Promise.all(colleges.split(',').map((k) => api.standings(k).then((d) => [k, d.conferences ?? []] as const).catch(() => [k, []] as const))) : Promise.resolve([])),
    [colleges],
    { keepPrevious: true },
  );
  const confName = useMemo(() => {
    const m = new Map<string, string>();
    for (const [k, list] of confTables.data ?? []) for (const cf of list) m.set(`${k}:${cf.id}`, cf.short);
    return m;
  }, [confTables.data]);
  const tagFor = (g: ScoreboardGame) => {
    if (!hasConferences(g.league)) return undefined;
    const names = [...new Set(g.competitors.map((t) => (t.conferenceId ? confName.get(`${g.league}:${t.conferenceId}`) : undefined)).filter(Boolean))];
    return names.length ? names.join(' vs ') : undefined;
  };
  const [conf, setConf] = useState<{ league: string; key: string }>({ league: '', key: '' });
  const confKey = conf.league === league ? conf.key : '';
  const confMatch = (g: ScoreboardGame) =>
    !confKey || g.competitors.some((t) => (confKey === 'top25' ? !!t.rank && t.rank <= 25 : t.conferenceId === confKey));
  const leagueGames = games.filter((g) => !league || g.league === league);
  // Every conference, with how many games it has on the picked day (0 = greyed; picking it jumps to its next game day).
  const confList = useMemo(() => {
    if (!hasConferences(league)) return [];
    const list = (confTables.data ?? []).find(([k]) => k === league)?.[1] ?? [];
    const count = (id: string) => leagueGames.filter((g) => g.competitors.some((t) => t.conferenceId === id)).length;
    return list.map((cf) => ({ ...cf, n: count(cf.id) }));
  }, [league, confTables.data, leagueGames]);
  const rankedCount = leagueGames.filter((g) => g.competitors.some((t) => !!t.rank && t.rank <= 25)).length;
  const [jumping, setJumping] = useState(false);
  const pickConf = async (key: string, n: number) => {
    setConf({ league, key });
    if (!key || n > 0) return;
    // Nothing that day: go to the next day this conference (or a ranked team) plays, looking two months ahead.
    setJumping(true);
    try {
      const m0 = `${day.getFullYear()}${String(day.getMonth() + 1).padStart(2, '0')}`;
      const n1 = new Date(day.getFullYear(), day.getMonth() + 1, 1);
      const m1 = `${n1.getFullYear()}${String(n1.getMonth() + 1).padStart(2, '0')}`;
      const lists = await Promise.all([m0, m1].map((m) => api.leagueMonth(league, m).catch(() => [] as ScoreboardGame[])));
      const after = ymd(addDays(day, 1));
      const next = lists
        .flat()
        .filter((g) => g.competitors.some((t) => (key === 'top25' ? !!t.rank && t.rank <= 25 : t.conferenceId === key)))
        .map((g) => ymd(new Date(g.date)))
        .filter((d) => d >= after)
        .sort()[0];
      if (next) setDay(parseYmd(next));
    } finally {
      setJumping(false);
    }
  };
  const shown = leagueGames.filter(confMatch);
  const groups = visible.map((l) => ({ league: l, games: sortGames(shown.filter((g) => g.league === l.key)) })).filter((x) => x.games.length);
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
      right={<LeagueSettings />}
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

      {hasConferences(league) && confList.length ? (
        <ConferenceFilter
          value={confKey}
          options={confList}
          ranked={rankedCount}
          college={league.includes('college')}
          onPick={pickConf}
          busy={jumping}
        />
      ) : null}

      {board.error && !board.data ? (
        <ErrorState error={board.error} onRetry={board.reload} />
      ) : board.loading && !board.data ? (
        <Spinner label="Loading games" shape="blocks" inScreen />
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
                <ScoreCard key={g.id} g={g} tracked={trackedIn(g, byTeam)} tag={tagFor(g)} />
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

/** College conference picker (like the Tracker's filter): conferences playing that day look live; the rest are greyed and jump to their next game day. */
function ConferenceFilter({
  value,
  options,
  ranked,
  college,
  onPick,
  busy,
}: {
  value: string;
  options: { id: string; short: string; name: string; n: number }[];
  ranked: number;
  /** College: conferences and a Top 25. Double-A: its three leagues. */
  college: boolean;
  onPick: (key: string, n: number) => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = !value ? (college ? 'All conferences' : 'All leagues') : value === 'top25' ? 'Top 25' : (options.find((o) => o.id === value)?.short ?? 'Conference');
  const active = !!value;
  const pick = (key: string, n: number) => {
    setOpen(false);
    onPick(key, n);
  };
  const sorted = [...options].sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || a.short.localeCompare(b.short));
  return (
    <View style={{ gap: 10 }}>
      <Row gap={10}>
        <Pressable
          onPress={() => setOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={college ? 'Filter by conference' : 'Filter by league'}
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => [
            { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, borderWidth: 1, borderColor: active || open ? c.accent : c.border, backgroundColor: active ? c.accentSoft : c.surface },
            pressed && { opacity: 0.7 },
          ]}
        >
          <FilterIcon color={active || open ? c.accent : c.textMuted} />
          <T size="sm" bold tone={active || open ? 'accent' : 'muted'}>
            {label}
          </T>
          <T size="sm" bold tone="muted" style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
            ›
          </T>
        </Pressable>
        {busy ? <ActivityIndicator size="small" color={c.textMuted} /> : null}
        <View style={{ flex: 1 }} />
        {active ? (
          <Pressable onPress={() => pick('', 1)} hitSlop={8} accessibilityRole="button">
            <T size="sm" bold tone="accent">
              Clear
            </T>
          </Pressable>
        ) : null}
      </Row>
      {open ? (
        <View style={[s.card, { gap: 8 }]}>
          <T size="xs" tone="muted">
            Greyed out: no games this day. Pick one to jump to its next game day.
          </T>
          <ScrollView style={{ maxHeight: 300 }} nestedScrollEnabled showsVerticalScrollIndicator>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            <Chip label="All (games this day)" active={!value} onPress={() => pick('', 1)} />
            {college ? <Chip label="Top 25" count={ranked} active={value === 'top25'} dim={!ranked} onPress={() => pick('top25', ranked)} /> : null}
            {sorted.map((o) => (
              <Chip key={o.id} label={o.short} count={o.n} active={value === o.id} dim={!o.n} onPress={() => pick(o.id, o.n)} />
            ))}
          </Row>
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
