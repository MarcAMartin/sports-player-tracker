import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View, type HostInstance } from 'react-native';
import { findLeague, groupByDay, type Bracket, type BracketMatchup, type ScoreboardGame, type ScoreboardTeam, type Standings } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { TeamLogo } from '@/components/avatar';
import { BetLine } from '@/components/bet-line';
import { PressLink } from '@/components/press-link';
import { Screen } from '@/components/screen';
import { Button, Chip, ErrorState, LiveDot, Row, s, Seg, SectionTitle, Spinner, T } from '@/components/ui';
import { api } from '@/lib/api';
import { gameHref, teamHref } from '@/lib/links';
import { c } from '@/lib/theme';

type Tab = 'standings' | 'schedule' | 'brackets';

/** College filter: everything, the Top 25, or one conference (by ESPN group id). */
type Filter = 'all' | 'top25' | string;

const ROW = 38;
const colWidth = (label: string) => (label.length > 3 ? 46 : 36);

const teamMatches = (f: Filter, t: ScoreboardTeam) => (f === 'top25' ? !!t.rank && t.rank <= 25 : t.conferenceId === f);
const gameMatches = (f: Filter, g: { competitors: ScoreboardTeam[] }) => f === 'all' || g.competitors.some((t) => teamMatches(f, t));

/** Brackets under the filter: a knockout stays whole if any of its teams match; a list of one-off games (bowls) keeps the games that match. */
function filterBrackets(list: Bracket[], f: Filter): Bracket[] {
  if (f === 'all') return list;
  return list.flatMap((b) => {
    const oneRound = b.groups.length === 1 && b.groups[0].rounds.length === 1;
    if (!oneRound) return (f === 'top25' ? b.ranked : b.conferenceIds?.includes(f)) ? [b] : [];
    const r = b.groups[0].rounds[0];
    const matchups = r.matchups.filter((m) => m.teams.some((t) => teamMatches(f, t)));
    return matchups.length ? [{ ...b, groups: [{ ...b.groups[0], rounds: [{ ...r, matchups }] }] }] : [];
  });
}

/** A league: standings, the month's schedule, and any knockout (NBA Cup, playoffs, March Madness, bowls) in its own tab. */
export default function LeagueScreen() {
  const params = useLocalSearchParams<{ league: string; tab?: Tab }>();
  const league = findLeague(params.league);
  const [tab, setTab] = useState<Tab>(params.tab === 'schedule' || params.tab === 'brackets' ? params.tab : 'standings');
  const [filter, setFilter] = useState<Filter>('all');
  const [byConf, setByConf] = useState(false);
  const key = league?.key ?? '';
  const table = useAsync(() => api.standings(key), [key]);
  const brackets = useAsync(() => api.brackets(key), [key]);
  if (!league) return <ErrorState error="Unknown league" />;
  const confs = table.data?.conferences;
  const hasBrackets = !!brackets.data?.length;
  const current = tab === 'brackets' && brackets.data && !hasBrackets ? 'standings' : tab;
  return (
    <>
      <Stack.Screen options={{ title: league.short }} />
      <Screen stacked>
        <Seg
          options={[
            { key: 'standings', label: 'Standings' },
            { key: 'schedule', label: 'Schedule' },
            ...(hasBrackets ? [{ key: 'brackets' as const, label: 'Brackets' }] : []),
          ]}
          value={current}
          onChange={setTab}
        />
        {confs?.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
            <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
            {table.data?.poll ? <Chip label="Top 25" active={filter === 'top25'} onPress={() => setFilter('top25')} /> : null}
            {confs.map((cf) => (
              <Chip key={cf.id} label={cf.short} active={filter === cf.id} onPress={() => setFilter(cf.id)} />
            ))}
          </ScrollView>
        ) : null}
        {current === 'standings' && table.data?.divisions?.length ? (
          <Row gap={6}>
            <Chip label="Division" active={!byConf} onPress={() => setByConf(false)} />
            <Chip label="Conference" active={byConf} onPress={() => setByConf(true)} />
          </Row>
        ) : null}
        {current === 'standings' ? (
          table.error ? (
            <ErrorState error={table.error} onRetry={table.reload} />
          ) : !table.data ? (
            <LoadingFill label="Loading standings" />
          ) : filter === 'top25' && table.data.poll ? (
            <PollTable poll={table.data.poll} league={league.key} />
          ) : (
            <StandingsTables
              d={
                table.data.divisions?.length && !byConf
                  ? { ...table.data, groups: table.data.divisions }
                  : filter === 'all'
                    ? table.data
                    : { ...table.data, groups: table.data.groups.filter((g) => g.conferenceId === filter) }
              }
            />
          )
        ) : current === 'schedule' ? (
          <ScheduleTab league={league.key} sport={league.sport} filter={filter} />
        ) : (
          <BracketsTab list={filterBrackets(brackets.data ?? [], filter)} league={league.key} />
        )}
      </Screen>
    </>
  );
}

// ---------------------------------------------------------------- standings

function PollTable({ poll, league }: { poll: NonNullable<Standings['poll']>; league: string }) {
  return (
    <View style={s.card}>
      <T bold>{poll.name}</T>
      <View>
        {poll.rows.map((r, i) => {
          const move = r.previous ? r.previous - r.rank : 0;
          return (
            <PressLink
              key={r.team.id}
              href={teamHref(league, r.team.id ?? '')}
              style={({ pressed }) => ({ height: ROW, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.border, opacity: pressed ? 0.6 : 1 })}
            >
              <T size="sm" bold style={{ width: 22, textAlign: 'right' }}>
                {r.rank}
              </T>
              <TeamLogo src={r.team.logo} size={20} />
              <T size="sm" bold numberOfLines={1} style={{ flex: 1 }}>
                {r.team.name}
              </T>
              <T size="xs" tone="dim">
                {r.record}
              </T>
              <T size="xs" bold tone={move > 0 ? 'win' : move < 0 ? 'loss' : 'dim'} style={{ width: 30, textAlign: 'right' }}>
                {move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '–'}
              </T>
            </PressLink>
          );
        })}
      </View>
    </View>
  );
}

function BracketsTab({ list, league }: { list: Bracket[]; league: string }) {
  if (!list.length)
    return (
      <T tone="muted" style={{ textAlign: 'center', paddingVertical: 24 }}>
        Nothing for this filter.
      </T>
    );
  return (
    <>
      {list.map((b) => (
        <BracketCard key={b.name} b={b} league={league} />
      ))}
    </>
  );
}

function StandingsTables({ d }: { d: Standings }) {
  const pinned = d.columns[d.columns.length - 1];
  const middle = d.columns.slice(0, -1);
  const tone = (key: string, v?: string) => (key === 'streak' ? (v?.startsWith('W') ? 'win' : v?.startsWith('L') ? 'loss' : 'default') : 'default');
  return (
    <>
      {d.groups.map((g) => (
        <View key={g.name} style={s.card}>
          <T bold>{g.name}</T>
          <Row gap={0} style={{ alignItems: 'flex-start' }}>
            {/* Teams */}
            <View style={{ width: 104 }}>
              <View style={{ height: 22 }} />
              {g.rows.map((r, i) => (
                <PressLink
                  key={r.team.id}
                  href={teamHref(d.league, r.team.id)}
                  style={({ pressed }) => ({ height: ROW, flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, borderTopColor: c.border, opacity: pressed ? 0.6 : 1 })}
                >
                  <T size="xs" tone="dim" style={{ width: 18, textAlign: 'right' }}>
                    {r.seed ?? i + 1}
                  </T>
                  <TeamLogo src={r.team.logo} size={20} />
                  <T size="sm" bold>
                    {r.team.abbreviation ?? r.team.name.slice(0, 4)}
                    {r.clinch ? (
                      <T size="xs" tone="dim">
                        {' '}
                        {r.clinch}
                      </T>
                    ) : null}
                  </T>
                </PressLink>
              ))}
            </View>
            {/* Stats, scrolling sideways when they don't fit */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
              <View style={{ flexGrow: 1 }}>
                <Row gap={0} style={{ height: 22, justifyContent: 'flex-end' }}>
                  {middle.map((col) => (
                    <T key={col.key} size="xs" tone="dim" bold style={{ width: colWidth(col.label), textAlign: 'right' }}>
                      {col.label}
                    </T>
                  ))}
                </Row>
                {g.rows.map((r) => (
                  <Row key={r.team.id} gap={0} style={{ height: ROW, justifyContent: 'flex-end', borderTopWidth: 1, borderTopColor: c.border }}>
                    {middle.map((col) => (
                      <T key={col.key} size="xs" style={{ width: colWidth(col.label), textAlign: 'right' }}>
                        {r.stats[col.key] || '–'}
                      </T>
                    ))}
                  </Row>
                ))}
              </View>
            </ScrollView>
            {/* Pinned last column */}
            {pinned ? (
              <View style={{ width: colWidth(pinned.label) + 8 }}>
                <View style={{ height: 22, justifyContent: 'center' }}>
                  <T size="xs" tone="dim" bold style={{ textAlign: 'right' }}>
                    {pinned.label}
                  </T>
                </View>
                {g.rows.map((r) => (
                  <View key={r.team.id} style={{ height: ROW, justifyContent: 'center', borderTopWidth: 1, borderTopColor: c.border }}>
                    <T size="xs" bold tone={tone(pinned.key, r.stats[pinned.key])} style={{ textAlign: 'right' }}>
                      {r.stats[pinned.key] || '–'}
                    </T>
                  </View>
                ))}
              </View>
            ) : null}
          </Row>
        </View>
      ))}
      {d.groups.some((g) => g.rows.some((r) => r.clinch)) ? (
        <T size="xs" tone="dim" style={{ textAlign: 'center' }}>
          Letters after a team mark a clinched spot (x playoffs, y division, z best record, e eliminated).
        </T>
      ) : null}
    </>
  );
}

function BracketCard({ b, league }: { b: Bracket; league: string }) {
  const one = b.groups.length === 1 && b.groups[0].rounds.length === 1 ? b.groups[0].rounds[0] : null;
  if (one)
    return (
      <View style={s.card}>
        <T bold size="lg">
          {b.name}
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {one.matchups.map((m) => (
            <View key={m.id} style={{ width: '48.5%' }}>
              <Matchup m={m} league={league} />
            </View>
          ))}
        </View>
      </View>
    );
  return (
    <View style={s.card}>
      <T bold size="lg">
        {b.name}
      </T>
      {b.groups.map((g, gi) => (
        <View key={g.name ?? `final-${gi}`} style={{ gap: 6 }}>
          {b.groups.length > 1 ? <SectionTitle>{g.name ?? 'Finals'}</SectionTitle> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {g.rounds.map((r) => (
              <View key={r.name} style={{ width: 170, gap: 8 }}>
                <T size="xs" tone="muted" bold numberOfLines={1}>
                  {r.name.toUpperCase()}
                </T>
                <View style={{ flex: 1, justifyContent: 'space-around', gap: 8 }}>
                  {r.matchups.map((m) => (
                    <Matchup key={m.id} m={m} league={league} />
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      ))}
    </View>
  );
}

function Matchup({ m, league }: { m: BracketMatchup; league: string }) {
  const last = m.games[m.games.length - 1];
  const sport = findLeague(league)?.sport ?? '';
  const live = m.games.some((g) => g.state === 'in');
  return (
    <PressLink
      href={gameHref({ sport, league, eventId: last.eventId })}
      style={({ pressed }) => ({ borderWidth: 1, borderColor: live ? 'rgba(255,92,122,0.45)' : c.border, borderRadius: 10, padding: 8, gap: 4, opacity: pressed ? 0.6 : 1 })}
    >
      {m.label ? (
        <T size="xs" tone="muted" bold numberOfLines={1}>
          {m.label}
        </T>
      ) : null}
      {m.teams.map((t) => {
        const lost = !!m.winnerId && m.winnerId !== t.id;
        const value = m.wins ? String(m.wins[t.id ?? ''] ?? 0) : (t.score ?? '');
        return (
          <Row key={t.id ?? t.abbreviation} gap={6} style={{ opacity: lost ? 0.5 : 1 }}>
            <TeamLogo src={t.logo} size={18} />
            <T size="sm" bold={m.winnerId === t.id} numberOfLines={1} style={{ flex: 1 }}>
              {t.rank && t.rank <= 25 ? (
                <T size="xs" tone="dim">
                  {t.rank}{' '}
                </T>
              ) : null}
              {t.abbreviation ?? t.shortName ?? 'TBD'}
            </T>
            <T size="sm" bold={m.winnerId === t.id}>
              {value}
            </T>
          </Row>
        );
      })}
      <Row gap={4}>
        {live && <LiveDot size={6} />}
        <T size="xs" tone={live ? 'loss' : 'dim'} numberOfLines={1}>
          {m.summary ?? (last.state === 'pre' ? new Date(last.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : last.statusText)}
        </T>
      </Row>
    </PressLink>
  );
}

// ---------------------------------------------------------------- schedule

function monthKey(d: Date) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function ScheduleTab({ league, sport, filter }: { league: string; sport: string; filter: Filter }) {
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [earlier, setEarlier] = useState(false);
  const games = useAsync(() => api.leagueMonth(league, month), [league, month], { keepPrevious: true });
  const shift = (by: number) => {
    const d = new Date(+month.slice(0, 4), +month.slice(4) - 1 + by, 1);
    setMonth(monthKey(d));
    setEarlier(false);
  };
  const label = new Date(+month.slice(0, 4), +month.slice(4) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const isNow = month === monthKey(new Date());
  // This month opens on today; earlier days fold behind a button.
  const { days, hidden } = useMemo(() => {
    const all = groupByDay((games.data ?? []).filter((g) => gameMatches(filter, g)));
    if (!isNow || earlier) return { days: all, hidden: 0 };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const from = all.findIndex((d) => new Date(d.items[0].date).getTime() >= today.getTime());
    return from <= 0 ? { days: all, hidden: 0 } : { days: all.slice(from), hidden: from };
  }, [games.data, isNow, earlier, filter]);

  return (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <Button title="‹" size="sm" kind="ghost" onPress={() => shift(-1)} />
        <T bold>{label}</T>
        <Button title="›" size="sm" kind="ghost" onPress={() => shift(1)} />
      </Row>
      {games.error ? (
        <ErrorState error={games.error} onRetry={games.reload} />
      ) : !games.data ? (
        <LoadingFill label="Loading schedule" />
      ) : !days.length && !hidden ? (
        <T tone="muted" style={{ textAlign: 'center', paddingVertical: 24 }}>
          {filter === 'all' ? 'No games this month.' : 'No games this month for this filter.'}
        </T>
      ) : (
        <>
          {hidden ? <Button title={`Show earlier this month (${hidden} days)`} size="sm" kind="ghost" onPress={() => setEarlier(true)} /> : null}
          {days.map((d) => (
            <View key={d.day} style={s.card}>
              <SectionTitle>{d.day}</SectionTitle>
              {d.items.map((g, i) => (
                <ScheduleRow key={g.id} g={g} sport={sport} first={i === 0} />
              ))}
            </View>
          ))}
        </>
      )}
    </>
  );
}

function ScheduleRow({ g, sport, first }: { g: ScoreboardGame; sport: string; first: boolean }) {
  const away = g.competitors.find((x) => x.homeAway === 'away') ?? g.competitors[0];
  const home = g.competitors.find((x) => x.homeAway === 'home') ?? g.competitors[1];
  const side = (t?: ScoreboardGame['competitors'][number]) =>
    t ? (
      <Row gap={6} style={{ opacity: g.state === 'post' && t.winner === false ? 0.55 : 1 }}>
        <TeamLogo src={t.logo} size={20} />
        <T size="sm" bold numberOfLines={1}>
          {t.rank && t.rank <= 25 ? (
            <T size="xs" tone="dim">
              {t.rank}{' '}
            </T>
          ) : null}
          {t.abbreviation ?? t.shortName}
        </T>
        {/* Final games: the record that game left them with. */}
        {t.record ? (
          <T size="xs" tone="dim">
            {t.record}
          </T>
        ) : null}
        <View style={{ flex: 1 }} />
        {g.state !== 'pre' ? (
          <T size="sm" bold>
            {t.score}
          </T>
        ) : null}
      </Row>
    ) : null;
  return (
    <PressLink
      href={gameHref({ sport, league: g.league, eventId: g.eventId })}
      style={({ pressed }) => ({ paddingVertical: 9, borderTopWidth: first ? 0 : 1, borderTopColor: c.border, gap: 6, opacity: pressed ? 0.6 : 1 })}
    >
      <Row gap={12}>
        <View style={{ flex: 1, gap: 4 }}>
          {side(away)}
          {side(home)}
        </View>
        <View style={{ minWidth: 48, maxWidth: 96, alignItems: 'flex-end' }}>
          <Row gap={4}>
            {g.state === 'in' && <LiveDot size={6} />}
            <T size="xs" tone={g.state === 'in' ? 'loss' : 'muted'} numberOfLines={1}>
              {g.state === 'pre' ? new Date(g.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : g.statusText}
            </T>
          </Row>
        </View>
      </Row>
      {g.odds ? <BetLine game={{ state: g.state, competitors: g.competitors, odds: g.odds }} small /> : null}
      {g.broadcast && g.state !== 'post' ? (
        <T size="xs" tone="muted" numberOfLines={1}>
          Watch: <T size="xs">{g.broadcast}</T>
        </T>
      ) : null}
      {g.note ? (
        <T size="xs" tone="dim" numberOfLines={1}>
          {g.note}
        </T>
      ) : null}
    </PressLink>
  );
}

/** The page loader filling from here to the bottom of the screen, so its logo sits at the screen's centre. */
function LoadingFill({ label }: { label: string }) {
  const { height: screen } = useWindowDimensions();
  const ref = useRef<HostInstance>(null);
  const [top, setTop] = useState<number | null>(null);
  return (
    <View
      ref={ref}
      onLayout={() => requestAnimationFrame(() => ref.current?.measureInWindow((_x, y) => setTop(y)))}
      style={{ height: top == null ? 400 : Math.max(240, screen - top), marginHorizontal: -14 }}
    >
      {top != null && <Spinner label={label} />}
    </View>
  );
}
