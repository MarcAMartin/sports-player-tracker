import { Stack, useLocalSearchParams } from 'expo-router';
import { PressLink } from '@/components/press-link';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { View } from 'react-native';
import { buildRadar, describeGame, experienceLabel, formatGameDate, rookieSeason, leagueLabel, primaryStatIndex, teamColor, type GameLog, type PlayerDetail, type PlayerSummary } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { Avatar, TeamLogo } from '@/components/avatar';
import { BetLine } from '@/components/bet-line';
import { CareerStats } from '@/components/career-stats';
import { FollowButton } from '@/components/follow-button';
import { FieldSituation, ScoringPlays } from '@/components/game-flow';
import { PlayerInsight } from '@/components/player-insight';
import { RadarChart } from '@/components/radar-chart';
import { Screen } from '@/components/screen';
import { Table } from '@/components/table';
import { Button, ErrorState, Row, s, Seg, SectionTitle, Spinner, T } from '@/components/ui';
import { api } from '@/lib/api';
import { gameHref, leadersHref } from '@/lib/links';
import { c } from '@/lib/theme';
import { useRefresh } from '@/lib/use-refresh';

export default function PlayerScreen() {
  const { sport, league, id } = useLocalSearchParams<{ sport: string; league: string; id: string }>();
  const ref = { sport, league, id };
  const player = useAsync(() => api.player(ref), [sport, league, id]);
  const log = useAsync(() => api.gamelog(ref).catch(() => null), [sport, league, id]);

  if (player.error) return <ErrorState error={player.error} onRetry={player.reload} />;
  if (!player.data) return <Spinner label="Loading player" shape="player" />;
  const p = player.data;
  const exp = experienceLabel(p?.experience);
  const color = teamColor(p.team?.color);
  const bio = (
    [
      ['Age', p.age],
      ['Height', p.height],
      ['Weight', p.weight],
      ['Born', p.birthPlace],
      ['Experience', p.experience],
      ['Draft', p.draft],
      ['Rookie season', rookieSeason(p)],
      ['College', p.college],
      ['Status', p.status],
    ] as [string, string | number | undefined][]
  ).filter(([, v]) => v != null && v !== '');

  return (
    <>
      <Stack.Screen options={{ title: p.shortName ?? p.name }} />
      <Screen stacked onRefresh={async () => player.reload()}>
        <View style={[s.card, { borderTopWidth: 3, borderTopColor: color, flexDirection: 'row', gap: 14, alignItems: 'center' }]}>
          <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={84} />
          <View style={{ flex: 1, gap: 4 }}>
            <Row gap={5}>
              <TeamLogo src={p.team?.logo} size={16} />
              <T size="xs" tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
                {[p.team?.name, leagueLabel(p.league)].filter(Boolean).join(' · ')}
              </T>
            </Row>
            <T bold="heavy" size="xl" numberOfLines={2}>
              {p.name}
              {exp ? (
                <T size="sm" tone="dim">
                  {`  (${exp})`}
                </T>
              ) : null}
            </T>
            <T size="sm" tone="muted">
              {[p.position, p.jersey && `#${p.jersey}`].filter(Boolean).join(' · ')}
            </T>
            <Row>
              <FollowButton player={p} />
              {p.espnUrl ? <Button title={p.espnUrl.includes('milb.com') ? 'MiLB ↗' : 'Profile ↗'} size="sm" kind="ghost" onPress={() => WebBrowser.openBrowserAsync(p.espnUrl!)} /> : null}
            </Row>
          </View>
        </View>

        {p.injury && (
          <View style={[s.card, { borderColor: p.injury.severity === 'out' ? c.loss : c.warn }]}>
            <T bold tone={p.injury.severity === 'out' ? 'loss' : 'warn'}>
              {p.injury.status}
              {p.injury.type ? ` · ${[p.injury.side, p.injury.type].filter(Boolean).join(' ')}` : ''}
              {p.injury.returnDate ? ` · back ~${formatGameDate(p.injury.returnDate)}` : ''}
            </T>
            {p.injury.note ? (
              <T size="sm" tone="muted">
                {p.injury.note}
              </T>
            ) : null}
          </View>
        )}

        {p.highlights.length > 0 && (
          <View style={s.card}>
            <SectionTitle>{p.highlightsTitle ?? 'Season'}</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {p.highlights.map((h) => {
                const tile = { flexGrow: 1, minWidth: '22%', alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: c.sunken } as const;
                const body = (
                  <>
                    <T bold="heavy" size="xl">
                      {h.value}
                    </T>
                    <T size="xs" tone="muted">
                      {h.label}
                    </T>
                    {h.rank ? (
                      <T size="xs" tone="accent">
                        {h.rank}
                        {h.leaders ? ' ›' : ''}
                      </T>
                    ) : null}
                  </>
                );
                return h.leaders ? (
                  <PressLink
                    key={h.name}
                    href={leadersHref(p, h)}
                    accessibilityLabel={`${h.displayName} ${h.value}, ${h.rank}. See the league's top 25`}
                    style={({ pressed }) => [tile, { borderWidth: 1, borderColor: pressed ? c.accent : 'transparent' }]}
                  >
                    {body}
                  </PressLink>
                ) : (
                  <View key={h.name} style={tile}>
                    {body}
                  </View>
                );
              })}
            </View>
          </View>
        )}

        <PlayerInsight player={p} />

        {buildRadar(p.stats) && (
          <View style={s.card}>
            <SectionTitle>Radar · season vs career</SectionTitle>
            <RadarChart stats={p.stats} />
          </View>
        )}

        <View style={s.card}>
          <SectionTitle>{p.gameLabel ?? 'Game'}</SectionTitle>
          {p.game ? (
            <PressLink href={gameHref({ sport: p.sport, league: p.league, eventId: p.game.id }, p.id)} style={{ gap: 6 }}>
                <Row gap={16}>
                  {p.game.competitors.map((x) => (
                    <Row key={x.abbreviation ?? x.name} gap={6}>
                      <TeamLogo src={x.logo} size={28} />
                      <T bold>{x.abbreviation}</T>
                      {p.game?.state !== 'pre' && (
                        <T bold="heavy" size="lg" tone={x.winner ? 'win' : 'default'}>
                          {x.score}
                        </T>
                      )}
                    </Row>
                  ))}
                </Row>
                <T size="sm" tone="muted">
                  {describeGame(p.game)} ›
                </T>
              </PressLink>
          ) : (
            <T tone="muted" size="sm">
              No game scheduled.
            </T>
          )}
          {bio.map(([k, v]) => (
            <Row key={k} style={{ justifyContent: 'space-between' }}>
              <T size="sm" tone="muted">
                {k}
              </T>
              <T size="sm" style={{ flexShrink: 1, textAlign: 'right' }}>
                {v}
              </T>
            </Row>
          ))}
        </View>

        <PlayerGameFlow player={p} lastEventId={log.data?.games[0]?.eventId} />

        <PlayerGames player={p} log={log.data ?? null} loading={log.loading} />

        {p.stats && (
          <View style={s.card}>
            <SectionTitle>Splits</SectionTitle>
            <Table
              head={p.stats.labels}
              firstWidth={110}
              rows={p.stats.rows.map((r, i) => ({
                key: r.name + i,
                first: (
                  <T size="sm" bold numberOfLines={2}>
                    {r.name}
                  </T>
                ),
                cells: r.values,
              }))}
            />
          </View>
        )}

        <CareerStats player={p} />
      </Screen>
    </>
  );
}

/** The live game's field and scores, or the last game's scores, with the player's own picked out. */
function PlayerGameFlow({ player, lastEventId }: { player: PlayerDetail; lastEventId?: string }) {
  const current = player.game && player.game.state !== 'pre' ? player.game.id : undefined;
  const eventId = current ?? lastEventId;
  const game = useAsync(
    () => (eventId ? api.boxScore({ sport: player.sport, league: player.league, eventId }).catch(() => null) : Promise.resolve(null)),
    [player.sport, player.league, eventId],
    { keepPrevious: true },
  );
  const g = game.data;
  useRefresh(game.reload, g?.state === 'in' ? 20_000 : null);
  if (!g || g.state === 'pre') return null;
  const opp = g.teams.find((t) => t.team.id !== player.team?.id);
  const title = g.state === 'in' ? 'Scoring plays · live' : `Last game${opp ? ` vs ${opp.team.abbreviation}` : ''} · scoring plays`;
  return (
    <>
      <FieldSituation g={g} />
      <ScoringPlays g={g} player={player} title={title} fold={false} />
    </>
  );
}

function PlayerGames({ player, log, loading }: { player: PlayerSummary; log: GameLog | null; loading: boolean }) {
  const hasLog = !!log && log.games.length > 0;
  const [picked, setPicked] = useState<'last' | 'next' | null>(null);
  const tab = picked ?? (hasLog || loading ? 'last' : 'next');
  return (
    <View style={s.card}>
      <Seg
        options={[
          { key: 'last', label: hasLog ? `Last ${Math.min(10, log!.games.length)} games` : 'Last games' },
          { key: 'next', label: 'Next games' },
        ]}
        value={tab}
        onChange={setPicked}
      />
      {tab === 'last' ? <LastGames player={player} log={log} loading={loading} /> : <NextGames player={player} />}
    </View>
  );
}

function LastGames({ player, log, loading }: { player: PlayerSummary; log: GameLog | null; loading: boolean }) {
  if (!log || !log.games.length)
    return (
      <T tone="muted" size="sm">
        {loading ? 'Loading games…' : 'No games played this season yet.'}
      </T>
    );
  const idx = primaryStatIndex(log);
  const last10 = log.games.slice(0, 10).reverse();
  const vals = last10.map((g) => parseFloat(g.values[idx]) || 0);
  const max = Math.max(1, ...vals);
  return (
    <View style={{ gap: 8 }}>
      <T size="xs" tone="muted">
        {log.displayNames[idx] ?? log.labels[idx]}
        {log.season ? ` · ${log.season}` : ''}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 90 }}>
        {last10.map((g, i) => (
          <View key={g.eventId} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <T size="xs" bold>
              {g.values[idx]}
            </T>
            <View
              style={{
                width: '100%',
                height: Math.max(3, (vals[i] / max) * 60),
                borderRadius: 4,
                backgroundColor: g.result === 'W' ? c.win : g.result === 'L' ? c.loss : c.textDim,
              }}
            />
            <T size="xs" tone="dim" numberOfLines={1}>
              {g.opponent?.abbreviation}
            </T>
          </View>
        ))}
      </View>
      <Table
        head={['Result', ...log.labels]}
        colWidths={[78]}
        firstHead="Game"
        firstWidth={96}
        rows={log.games.slice(0, 15).map((g) => ({
          key: g.eventId,
          first: (
            <PressLink href={gameHref({ sport: player.sport, league: player.league, eventId: g.eventId }, player.id)}>
                <T size="xs" tone="muted">
                  {formatGameDate(g.date)}
                </T>
                <T size="sm" bold>
                  {g.atVs} {g.opponent?.abbreviation}
                </T>
              </PressLink>
          ),
          cells: [`${g.result ?? ''} ${g.score ?? ''}`.trim(), ...g.values],
        }))}
      />
    </View>
  );
}

function NextGames({ player }: { player: PlayerSummary }) {
  const next = useAsync(() => api.upcoming(player), [player.sport, player.league, player.id]);
  if (next.error)
    return (
      <T tone="muted" size="sm">
        Couldn&apos;t load the schedule: {next.error.message}
      </T>
    );
  if (!next.data)
    return (
      <T tone="muted" size="sm">
        Loading schedule…
      </T>
    );
  if (!next.data.length)
    return (
      <T tone="muted" size="sm">
        No upcoming games scheduled.
      </T>
    );
  return (
    <View style={{ gap: 6 }}>
      {next.data.map((g) => {
        const mine = g.competitors.find((x) => x.id === g.teamId);
        const opp = g.competitors.find((x) => x.id !== g.teamId);
        const d = new Date(g.date);
        return (
          <PressLink key={g.eventId} href={gameHref({ sport: player.sport, league: player.league, eventId: g.eventId }, player.id)} style={{ gap: 4, padding: 9, borderRadius: 11, backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border }}>
              <Row gap={5}>
                <T size="sm" bold>
                  {d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} ·{' '}
                  {g.timeValid ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'TBD'}
                </T>
                <T size="sm" tone="muted">
                  {mine?.homeAway === 'away' ? '@' : 'vs'}
                </T>
                <TeamLogo src={opp?.logo} size={16} />
                <T size="sm">{opp?.abbreviation}</T>
                <T tone="dim" style={{ marginLeft: 'auto' }}>
                  ›
                </T>
              </Row>
              {g.broadcast ? (
                <T size="xs" tone="dim">
                  {g.broadcast}
                </T>
              ) : null}
              {g.odds ? <BetLine game={{ state: 'pre', competitors: g.competitors, odds: g.odds }} small /> : null}
            </PressLink>
        );
      })}
    </View>
  );
}
