import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View, type HostInstance } from 'react-native';
import { findLeague, groupByDay, type Bracket, type BracketMatchup, type ScoreboardGame, type Standings } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { TeamLogo } from '@/components/avatar';
import { BetLine } from '@/components/bet-line';
import { PressLink } from '@/components/press-link';
import { Screen } from '@/components/screen';
import { Button, ErrorState, LiveDot, Row, s, Seg, SectionTitle, Spinner, T } from '@/components/ui';
import { api } from '@/lib/api';
import { gameHref, teamHref } from '@/lib/links';
import { c } from '@/lib/theme';

type Tab = 'standings' | 'schedule';

/** A league: standings (with any knockout bracket on top) or the month's schedule. */
export default function LeagueScreen() {
  const params = useLocalSearchParams<{ league: string; tab?: Tab }>();
  const league = findLeague(params.league);
  const [tab, setTab] = useState<Tab>(params.tab === 'schedule' ? 'schedule' : 'standings');
  if (!league) return <ErrorState error="Unknown league" />;
  return (
    <>
      <Stack.Screen options={{ title: league.short }} />
      <Screen stacked>
        <Seg
          options={[
            { key: 'standings', label: 'Standings' },
            { key: 'schedule', label: 'Schedule' },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'standings' ? <StandingsTab league={league.key} /> : <ScheduleTab league={league.key} sport={league.sport} />}
      </Screen>
    </>
  );
}

// ---------------------------------------------------------------- standings + brackets

function StandingsTab({ league }: { league: string }) {
  const table = useAsync(() => api.standings(league), [league]);
  const brackets = useAsync(() => api.brackets(league), [league]);
  return (
    <>
      {(brackets.data ?? []).map((b) => (
        <BracketCard key={b.name} b={b} league={league} />
      ))}
      {table.error ? (
        <ErrorState error={table.error} onRetry={table.reload} />
      ) : !table.data ? (
        <LoadingFill label="Loading standings" />
      ) : (
        <StandingsTables d={table.data} />
      )}
    </>
  );
}

const ROW = 38;
const colWidth = (label: string) => (label.length > 3 ? 46 : 36);

/** Team column fixed on the left, stats scroll sideways, the last column (STRK / PTS) pinned on the right. */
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
      {m.teams.map((t) => {
        const lost = !!m.winnerId && m.winnerId !== t.id;
        const value = m.wins ? String(m.wins[t.id ?? ''] ?? 0) : (t.score ?? '');
        return (
          <Row key={t.id ?? t.abbreviation} gap={6} style={{ opacity: lost ? 0.5 : 1 }}>
            <TeamLogo src={t.logo} size={18} />
            <T size="sm" bold={m.winnerId === t.id} numberOfLines={1} style={{ flex: 1 }}>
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

function ScheduleTab({ league, sport }: { league: string; sport: string }) {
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
    const all = groupByDay(games.data ?? []);
    if (!isNow || earlier) return { days: all, hidden: 0 };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const from = all.findIndex((d) => new Date(d.items[0].date).getTime() >= today.getTime());
    return from <= 0 ? { days: all, hidden: 0 } : { days: all.slice(from), hidden: from };
  }, [games.data, isNow, earlier]);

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
      ) : !games.data.length ? (
        <T tone="muted" style={{ textAlign: 'center', paddingVertical: 24 }}>
          No games this month.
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
          {t.abbreviation ?? t.shortName}
        </T>
        {/* Upcoming / live: today's record. Final: the record that game left them with, after the score. */}
        {t.record && g.state !== 'post' ? (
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
        {g.state === 'post' && t.record ? (
          <T size="xs" tone="dim" style={{ minWidth: 40, textAlign: 'right' }}>
            {t.record}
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
        <View style={{ width: 92, alignItems: 'flex-end' }}>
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
