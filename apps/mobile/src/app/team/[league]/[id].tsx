import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { findLeague, formatGameDate, teamColor, type TeamSchedule, type TeamScheduleGame } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { Avatar, TeamLogo } from '@/components/avatar';
import { FollowButton } from '@/components/follow-button';
import { Collapsible } from '@/components/game-flow';
import { PressLink } from '@/components/press-link';
import { Screen } from '@/components/screen';
import { TeamBell } from '@/components/team-bell';
import { TrendingList } from '@/components/trending-list';
import { AdCard } from '@/components/ad-card';
import { Button, ErrorState, LiveDot, Row, s, SectionTitle, Spinner, T } from '@/components/ui';
import { api } from '@/lib/api';
import { gameHref, playerHref } from '@/lib/links';
import { c } from '@/lib/theme';

/** One team: record and form, the week's trending players, the season schedule with results, the roster. */
export default function TeamScreen() {
  const { league, id } = useLocalSearchParams<{ league: string; id: string }>();
  const sched = useAsync(() => api.teamSchedule(league, id), [league, id], { keepPrevious: true });
  const refresh = () => sched.refresh();

  return (
    <>
      <Stack.Screen options={{ title: sched.data?.team.name ?? 'Team' }} />
      {sched.error && !sched.data ? (
        <ErrorState error={sched.error} onRetry={sched.reload} />
      ) : !sched.data ? (
        <Spinner label="Loading team" shape="player" />
      ) : (
        <Screen stacked onRefresh={refresh}>
          <TeamHeader league={league} d={sched.data} />
          {/* Sponsored card under the team header. */}
          <AdCard contentUrl={`https://www.mystatline.com/team/${league}/${sched.data.team.id}`} />
          <TeamTrending league={league} d={sched.data} />
          <Schedule league={league} d={sched.data} />
          <TeamRoster league={league} d={sched.data} />
        </Screen>
      )}
    </>
  );
}

function wl(games: TeamScheduleGame[]): string {
  const w = games.filter((g) => g.result === 'W').length;
  const l = games.filter((g) => g.result === 'L').length;
  const t = games.filter((g) => g.result === 'T').length;
  return t ? `${w}-${l}-${t}` : `${w}-${l}`;
}

function TeamHeader({ league, d }: { league: string; d: TeamSchedule }) {
  const played = d.games.filter((g) => g.result);
  const last = played.slice(-10);
  // Current streak: W3, L2 …
  let streak = '';
  for (let i = played.length - 1, n = 0; i >= 0; i--) {
    if (played[i].result !== played[played.length - 1].result) break;
    streak = `${played[i].result}${++n}`;
  }
  const facts = [
    { label: 'Home', value: wl(played.filter((g) => g.home)) },
    { label: 'Away', value: wl(played.filter((g) => !g.home)) },
    { label: 'Last 10', value: wl(last) },
    ...(streak ? [{ label: 'Streak', value: streak }] : []),
  ];
  return (
    <View style={[s.card, { borderTopWidth: 3, borderTopColor: teamColor(d.team.color) }]}>
      <Row gap={12}>
        <TeamLogo src={d.team.logo} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <T bold size="lg">
            {d.team.rank ? <T tone="muted">{d.team.rank} </T> : null}
            {d.team.name}
          </T>
          <T size="sm" tone="muted">
            {[d.record, d.standing].filter(Boolean).join(' · ')}
          </T>
          {d.season ? (
            <T size="xs" tone="dim">
              {d.season} season
            </T>
          ) : null}
        </View>
        <TeamBell league={league} team={d.team} />
      </Row>
      {played.length ? (
        <Row style={{ justifyContent: 'space-between' }}>
          {facts.map((f) => (
            <View key={f.label} style={{ alignItems: 'center', flex: 1 }}>
              <T bold>{f.value}</T>
              <T size="xs" tone="dim">
                {f.label}
              </T>
            </View>
          ))}
        </Row>
      ) : null}
      {last.length ? (
        <Row gap={4} style={{ justifyContent: 'center' }}>
          {last.map((g) => (
            <View
              key={g.eventId}
              style={{ width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: g.result === 'W' ? 'rgba(52,211,153,0.18)' : g.result === 'L' ? 'rgba(255,92,122,0.18)' : c.border }}
            >
              <T size="xs" bold tone={g.result === 'W' ? 'win' : g.result === 'L' ? 'loss' : 'muted'}>
                {g.result}
              </T>
            </View>
          ))}
        </Row>
      ) : null}
    </View>
  );
}

function TeamTrending({ league, d }: { league: string; d: TeamSchedule }) {
  const board = useAsync(() => api.teamTrending(league, [d.team.id]), [league, d.team.id]);
  if (board.error) return null;
  const rows = board.data?.[0]?.players ?? [];
  return (
    <View style={s.card}>
      <T bold size="lg">
        Trending
      </T>
      {board.data ? (
        <TrendingList rows={rows} color={teamColor(d.team.color)} empty="No games for this team in the past week." />
      ) : (
        <T size="sm" tone="muted">
          Loading…
        </T>
      )}
      <T size="xs" tone="dim" style={{ textAlign: 'center' }}>
        Ranked by the week&apos;s Trending score (production over the last 7 days), 100 = best in the league.
      </T>
    </View>
  );
}

function Schedule({ league, d }: { league: string; d: TeamSchedule }) {
  const sport = findLeague(league)?.sport ?? '';
  const [all, setAll] = useState(false);
  // By default: the last 5 results, anything live, and the next 5.
  const shown = useMemo(() => {
    if (all) return d.games;
    const next = d.games.findIndex((g) => g.state !== 'post');
    const at = next < 0 ? d.games.length : next;
    return d.games.slice(Math.max(0, at - 5), at + 5);
  }, [all, d.games]);
  if (!d.games.length) return null;
  return (
    <Collapsible id="team-schedule" title="Schedule" note={`${wl(d.games)} · ${d.games.length} games`}>
      <View>
        {shown.map((g, i) => (
          <PressLink
            key={g.eventId}
            href={gameHref({ sport, league, eventId: g.eventId })}
            style={({ pressed }) => [{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: c.border, opacity: pressed ? 0.6 : 1 }]}
          >
            <Row gap={10}>
              <T size="xs" tone="dim" style={{ width: 74 }}>
                {formatGameDate(g.date)}
              </T>
              <T size="sm" tone="muted" style={{ width: 16 }}>
                {g.home ? 'vs' : '@'}
              </T>
              <TeamLogo src={g.opponent.logo} size={22} />
              <T size="sm" bold numberOfLines={1} style={{ flex: 1 }}>
                {g.opponent.rank ? <T size="xs" tone="dim">{g.opponent.rank} </T> : null}
                {g.opponent.abbreviation ?? g.opponent.name}
              </T>
              {g.state === 'post' ? (
                <Row gap={8}>
                  <T size="sm" bold tone={g.result === 'W' ? 'win' : g.result === 'L' ? 'loss' : 'muted'}>
                    {g.result ?? ''} {g.teamScore}-{g.oppScore}
                  </T>
                  {g.record ? (
                    <T size="xs" tone="dim" style={{ minWidth: 38, textAlign: 'right' }}>
                      {g.record}
                    </T>
                  ) : null}
                </Row>
              ) : g.state === 'in' ? (
                <Row gap={5}>
                  <LiveDot />
                  <T size="sm" bold tone="loss">
                    {g.teamScore}-{g.oppScore}
                  </T>
                </Row>
              ) : (
                <T size="xs" tone="muted">
                  {[g.timeValid ? new Date(g.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'TBD', g.broadcast].filter(Boolean).join(' · ')}
                </T>
              )}
            </Row>
          </PressLink>
        ))}
      </View>
      {d.games.length > shown.length || all ? (
        <Button title={all ? 'Show recent and next' : `Show full season (${d.games.length})`} size="sm" kind="ghost" onPress={() => setAll((v) => !v)} />
      ) : null}
    </Collapsible>
  );
}

function TeamRoster({ league, d }: { league: string; d: TeamSchedule }) {
  const roster = useAsync(() => api.roster(league, d.team.id), [league, d.team.id]);
  return (
    <View style={s.card}>
      <T bold size="lg">
        Roster · track anyone
      </T>
      {roster.error ? (
        <T size="sm" tone="muted">
          Couldn&apos;t load the roster.
        </T>
      ) : !roster.data ? (
        <T size="sm" tone="muted">
          Loading roster…
        </T>
      ) : (
        roster.data.groups.map((grp) => (
          <View key={grp.name} style={{ gap: 8 }}>
            {roster.data!.groups.length > 1 && <SectionTitle>{grp.name}</SectionTitle>}
            {grp.players.map((pl) => {
              const player = { ...pl, team: pl.team ?? d.team };
              return (
                <Row key={pl.id}>
                  <PressLink href={playerHref(player)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={32} />
                    <View style={{ flex: 1 }}>
                      <T bold size="sm" numberOfLines={1}>
                        {player.name}
                      </T>
                      <T size="xs" tone="dim">
                        {[player.position, player.jersey && `#${player.jersey}`].filter(Boolean).join(' · ')}
                      </T>
                    </View>
                  </PressLink>
                  <FollowButton player={player} compact />
                </Row>
              );
            })}
          </View>
        ))
      )}
    </View>
  );
}
