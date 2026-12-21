import { Stack, useLocalSearchParams } from 'expo-router';
import { PressLink } from '@/components/press-link';
import { useState } from 'react';
import { View } from 'react-native';
import {
  fantasyBoard,
  gameTrending,
  formatGameDate,
  leagueLabel,
  liveLine,
  type TodayStatLine,
  matchupColors,
  teamColor,
  type BoxScore,
  type BoxScoreCategory,
  type BoxScoreTeam,
  type PlayerSummary,
  type PreviewTeam,
  type TeamRef,
} from '@player-radar/shared';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { AdCard } from '@/components/ad-card';
import { Avatar, TeamLogo } from '@/components/avatar';
import { BetLine } from '@/components/bet-line';
import { FollowButton } from '@/components/follow-button';
import { GameBell } from '@/components/game-bell';
import { FantasyLine } from '@/components/fantasy-line';
import { CourtChart } from '@/components/court';
import { Collapsible, FieldSituation, PlayByPlay, ScoringPlays } from '@/components/game-flow';
import { Screen } from '@/components/screen';
import { Table } from '@/components/table';
import { InjuryTag } from '@/components/today-card';
import { Button, ErrorState, LiveDot, Row, s, Seg, SectionTitle, Spinner, Stat, T } from '@/components/ui';
import { api } from '@/lib/api';
import { playerHref, teamHref } from '@/lib/links';
import { c } from '@/lib/theme';
import { useRefresh } from '@/lib/use-refresh';
import { RefreshNote } from '@/components/refresh-note';
import { TrendingList } from '@/components/trending-list';

/** Periods in a regulation game: 4 quarters, 3 periods, 2 halves (soccer, college basketball), 9 innings. */
function regulationPeriods(sport: string, league: string): number {
  if (sport === 'hockey') return 3;
  if (sport === 'soccer') return 2;
  if (sport === 'baseball') return 9;
  if (sport === 'basketball' && /college/.test(league)) return 2;
  return 4;
}

function periodLabels(sport: string, n: number): string[] {
  const regulation = sport === 'hockey' ? 3 : sport === 'soccer' ? 2 : sport === 'baseball' ? Infinity : 4;
  return Array.from({ length: n }, (_, i) => {
    if (sport === 'soccer') return i < 2 ? `${i + 1}H` : `ET${i - 1}`;
    if (i < regulation) return String(i + 1);
    const ot = i - regulation + 1;
    return sport === 'hockey' && ot > 1 ? 'SO' : ot === 1 ? 'OT' : `${ot}OT`;
  });
}

/** Box score (live / final) or match preview (before the start), with track buttons on every player. */
export default function GameScreen() {
  const { sport, league, id, player } = useLocalSearchParams<{ sport: string; league: string; id: string; player?: string }>();
  const game = useAsync(() => api.boxScore({ sport, league, eventId: id }), [sport, league, id], { keepPrevious: true });
  // Opened for a player (their card, profile or an alert): their name, this game's line and fantasy points go on top.
  const focused = !!player;
  const who = useAsync(() => (focused ? api.player({ sport, league, id: player! }) : Promise.resolve(null)), [focused, sport, league, player]);
  const live = game.data?.state === 'in';
  useRefresh(game.reload, live ? 20_000 : null);
  const [a, h] = game.data?.teams ?? [];
  const title = a && h ? `${a.team.abbreviation} @ ${h.team.abbreviation}` : 'Game';

  return (
    <>
      <Stack.Screen options={{ title }} />
      {game.error && !game.data ? (
        <ErrorState error={game.error} onRetry={game.reload} />
      ) : !game.data ? (
        <Spinner label="Loading box score" shape="game" />
      ) : (
        <Screen stacked onRefresh={game.refresh}>
          {focused && <PlayerFocus g={game.data} id={player!} detail={who.data ?? undefined} />}
          {/* Opened from Player Watch (for one player) the page stays as it was; otherwise the tracked players in this game fold up here. */}
          {!focused && <YourPlayers g={game.data} />}
          {live && <RefreshNote interval={20_000} updatedAt={game.updatedAt} loading={game.loading} />}
          <Scoreboard g={game.data} />
          {/* Sponsored card between the score and the field / court / preview. */}
          <AdCard contentUrl={`https://www.mystatline.com/game/${sport}/${league}/${id}`} />
          {game.data.state === 'pre' ? (
            <MatchPreview g={game.data} />
          ) : (
            <>
              <FieldSituation g={game.data} />
              <CourtChart g={game.data} />
              <ScoringPlays g={game.data} player={highlighted(game.data, player)} />
              <PlayByPlay g={game.data} player={highlighted(game.data, player)} />
              <GameTrending g={game.data} highlight={player} />
              <BoxScoreTables g={game.data} highlight={player} />
            </>
          )}
        </Screen>
      )}
    </>
  );
}

/** The player's own lines in this game's box score, one per category (Passing, Rushing…). */
function playerLines(g: BoxScore, id: string) {
  const lines: TodayStatLine[] = [];
  let athlete: BoxScore['teams'][number]['categories'][number]['athletes'][number] | undefined;
  let team: TeamRef | undefined;
  for (const t of g.teams)
    for (const cat of t.categories)
      for (const a of cat.athletes)
        if (a.id === id) {
          athlete ??= a;
          team ??= t.team;
          if (!a.didNotPlay && a.stats.length) lines.push({ category: cat.name, labels: cat.labels, values: a.stats });
        }
  return { athlete, team, lines };
}

/**
 * The player the page was opened for, on top: name, this game's stat line and (football) fantasy
 * points, live. The game itself follows below.
 */
function PlayerFocus({
  g,
  id,
  detail,
  flat,
}: {
  g: BoxScore;
  id: string;
  detail?: PlayerSummary & { injury?: { status: string; severity: string; type?: string; side?: string } };
  /** Inside another card (Your players): no card of its own, a rule above instead. */
  flat?: boolean;
}) {
  const { athlete, team, lines } = playerLines(g, id);
  const name = detail?.name ?? athlete?.name;
  if (!name) return null;
  const live = g.state === 'in';
  const t = detail?.team ?? team;
  const p: PlayerSummary = { id, sport: g.sport, league: g.league, name, headshot: detail?.headshot ?? athlete?.headshot, team: t, position: detail?.position ?? athlete?.position };
  // Recording stats in this game means they're playing, whatever the pre-game report said.
  const inj = g.state !== 'pre' && lines.length ? undefined : detail?.injury;
  const out = inj?.severity === 'out';
  const color = teamColor(t?.color);
  return (
    <View
      style={
        flat
          ? { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border }
          : [s.card, { borderTopWidth: 3, borderTopColor: color, gap: 10 }, live && { borderColor: 'rgba(74,134,255,0.45)', borderTopColor: color }]
      }
    >
      <Row gap={12}>
        <PressLink href={playerHref(p)} style={out ? { opacity: 0.55 } : undefined}>
          <Avatar name={name} src={p.headshot} color={t?.color} size={58} />
        </PressLink>
        <View style={{ flex: 1, gap: 2 }}>
          <PressLink href={playerHref(p)}>
            <T bold="heavy" size="xl" numberOfLines={1}>
              {name}
            </T>
          </PressLink>
          <Row gap={6}>
            <T tone="muted" size="sm" numberOfLines={1} style={{ flexShrink: 1 }}>
              {[t?.abbreviation, p.position, (detail?.jersey ?? athlete?.jersey) && `#${detail?.jersey ?? athlete?.jersey}`].filter(Boolean).join(' · ')}
            </T>
            {inj && <InjuryTag label={inj.status} out={out} />}
          </Row>
        </View>
        <FollowButton player={p} compact />
      </Row>
      {inj ? (
        <T size="sm" tone={out ? 'loss' : 'warn'}>
          <T size="sm" bold tone={out ? 'loss' : 'warn'}>
            {out ? `${inj.status} for this game` : inj.status}
          </T>
          {[inj.side, inj.type].filter(Boolean).length ? ` · ${[inj.side, inj.type].filter(Boolean).join(' ')}` : ''}
        </T>
      ) : null}
      <Row gap={5}>
        {live && <LiveDot />}
        <T size="xs" bold tone={live ? 'loss' : 'muted'} style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
          {live ? `This game · ${g.statusText}` : g.state === 'post' ? 'This game · Final' : 'This game'}
        </T>
      </Row>
      {lines.length ? (
        lines.map((line, i) => (
          <View key={i} style={{ gap: 3 }}>
            {line.category && lines.length > 1 && (
              <T tone="dim" size="xs" bold style={{ textTransform: 'uppercase' }}>
                {line.category}
              </T>
            )}
            <Row gap={12} style={{ flexWrap: 'wrap' }}>
              {liveLine(line.labels, line.values, 6).map((st) => (
                <Stat key={st.label} value={st.value} label={st.label} />
              ))}
            </Row>
          </View>
        ))
      ) : (
        <T tone="muted" size="sm">
          {g.state === 'pre' ? 'Hasn’t started yet' : athlete?.didNotPlay || out ? 'Not playing in this game' : live ? 'No stats yet' : 'No stats in this game'}
        </T>
      )}
      {g.sport === 'football' && lines.length > 0 && <FantasyLine stats={lines} live={live} />}
    </View>
  );
}

/** Tracked players in this game: on either team, or in the box score (traded, or the team isn't saved). */
function trackedInGame(g: BoxScore, entries: PlayerSummary[]): PlayerSummary[] {
  const teams = new Set(g.teams.map((t) => t.team.id));
  const inBox = new Set(g.teams.flatMap((t) => t.categories.flatMap((cat) => cat.athletes.map((a) => a.id))));
  return entries.filter((p) => p.league === g.league && ((p.team?.id && teams.has(p.team.id)) || inBox.has(p.id)));
}

/**
 * Game opened from the Games tab: the tracked players in it as overlapping circles with a count.
 * Opened, each one's game card (line, fantasy points, injury) like the Player Watch view.
 */
function YourPlayers({ g }: { g: BoxScore }) {
  const { entries } = useWatchlist();
  const mine = trackedInGame(g, entries);
  if (!mine.length) return null;
  const label = mine.length === 1 ? mine[0].name : `${mine.length} of your players`;
  return (
    <Collapsible
      id="mine"
      title={label}
      head={
        <Row gap={10}>
          <Row>
            {mine.slice(0, 4).map((p, i) => (
              <View key={p.id} style={{ marginLeft: i ? -10 : 0, borderRadius: 99, borderWidth: 2, borderColor: c.surface, zIndex: 10 - i }}>
                <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={32} />
              </View>
            ))}
            {mine.length > 4 ? (
              <View style={{ marginLeft: -10, width: 36, height: 36, borderRadius: 99, borderWidth: 2, borderColor: c.surface, backgroundColor: c.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
                <T size="xs" bold tone="muted">{`+${mine.length - 4}`}</T>
              </View>
            ) : null}
          </Row>
          <T bold tone="accent" numberOfLines={1} style={{ flexShrink: 1 }}>
            {label}
          </T>
        </Row>
      }
    >
      {mine.map((p) => (
        <TrackedFocus key={p.id} g={g} p={p} />
      ))}
    </Collapsible>
  );
}

/** One tracked player's card inside Your players (fetches their injury / details when opened). */
function TrackedFocus({ g, p }: { g: BoxScore; p: PlayerSummary }) {
  const who = useAsync(() => api.player({ sport: g.sport, league: g.league, id: p.id }), [g.sport, g.league, p.id]);
  return <PlayerFocus g={g} id={p.id} detail={who.data ?? p} flat />;
}

/** The player the page was opened for (from a player page or an alert), to pick out their scores. */
function highlighted(g: BoxScore, id?: string) {
  if (!id) return undefined;
  for (const t of g.teams) for (const cat of t.categories) for (const a of cat.athletes) if (a.id === id) return { id, name: a.name, shortName: a.shortName };
  return undefined;
}

function Scoreboard({ g }: { g: BoxScore }) {
  const [away, home] = g.teams;
  // Every regulation period from the start (2–4 at 0 in the 1st quarter), overtime as it comes; a finished game
  // shows what was played (7-inning doubleheaders).
  const played = Math.max(away?.linescores.length ?? 0, home?.linescores.length ?? 0);
  const labels = periodLabels(g.sport, g.state === 'pre' ? 0 : g.state === 'post' && played ? played : Math.max(played, regulationPeriods(g.sport, g.league)));
  const when = g.state === 'pre' ? formatGameDate(g.date, true) : g.statusText;
  return (
    <View style={[s.card, g.state === 'in' && { borderColor: 'rgba(255,92,122,0.45)' }]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <TeamSide t={away} league={g.league} final={g.state === 'post'} />
        <View style={{ alignItems: 'center', gap: 2, flexShrink: 1 }}>
          <Row gap={5}>
            {g.state === 'in' && <LiveDot />}
            <T bold size="sm" tone={g.state === 'in' ? 'loss' : 'default'} style={{ textAlign: 'center' }}>
              {when}
            </T>
          </Row>
          <T size="xs" tone="muted">
            {leagueLabel(g.league)}
          </T>
        </View>
        <TeamSide t={home} league={g.league} final={g.state === 'post'} right />
      </Row>
      {labels.length > 0 && (
        // Fixed width so the line score sits centred under the scores instead of hugging the left edge.
        <View style={{ alignSelf: 'center', width: 56 + 34 * (labels.length + 1), maxWidth: '100%' }}>
        <Table
          firstWidth={56}
          cellWidth={34}
          head={[...labels, g.sport === 'baseball' ? 'R' : 'T']}
          rows={[away, home]
            .filter((t): t is BoxScoreTeam => !!t)
            .map((t) => ({
              key: t.team.id,
              first: (
                <T bold size="sm">
                  {t.team.abbreviation}
                </T>
              ),
              cells: [...labels.map((_, i) => t.linescores[i] ?? '0'), t.score ?? ''],
            }))}
        />
        </View>
      )}
      <BetLine
        game={{
          state: g.state,
          odds: g.odds,
          competitors: g.teams.map((t) => ({ id: t.team.id, abbreviation: t.team.abbreviation, score: t.score, homeAway: t.homeAway })),
        }}
        showProvider
        center
      />
      {g.venue || g.state !== 'pre' ? (
        <T size="xs" tone="dim" style={{ textAlign: 'center' }}>
          {[g.state !== 'pre' ? formatGameDate(g.date) : null, g.venue].filter(Boolean).join(' · ')}
        </T>
      ) : null}
      {/* Before the game the preview card says where to watch; once it's on, it's here. */}
      {g.state === 'in' && g.broadcast ? (
        <T size="sm" style={{ textAlign: 'center' }}>
          <T size="sm" tone="muted">
            Watch:{' '}
          </T>
          {g.broadcast}
        </T>
      ) : null}
    </View>
  );
}

function TeamSide({ t, league, final, right }: { t?: BoxScoreTeam; league: string; final: boolean; right?: boolean }) {
  if (!t) return <View />;
  const lost = final && t.winner === false;
  return (
    <View style={{ flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, opacity: lost ? 0.55 : 1 }}>
      {/* With no team logos, the team is a chip so it reads as a link to its page (trending, schedule, roster). */}
      <PressLink
        href={teamHref(league, t.team.id)}
        accessibilityLabel={`${t.team.name} team page`}
        hitSlop={8}
        style={({ pressed }) => ({
          alignItems: 'center',
          gap: 2,
          paddingVertical: 6,
          paddingHorizontal: 10,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: pressed ? c.accent : c.hairline,
          backgroundColor: pressed ? c.accentSoft : c.tint,
        })}
      >
        <TeamLogo src={t.team.logo} size={40} />
        <T bold size="sm">
          {t.team.rank ? <T size="xs" tone="dim">{t.team.rank} </T> : null}
          {t.team.abbreviation}
          <T bold size="sm" style={{ color: c.accent }}> ›</T>
        </T>
        {t.record ? (
          <T size="xs" tone="dim">
            {t.record}
          </T>
        ) : null}
      </PressLink>
      <T bold="heavy" style={{ fontSize: 30 }}>
        {t.score ?? ''}
      </T>
    </View>
  );
}

function BoxScoreTables({ g, highlight }: { g: BoxScore; highlight?: string }) {
  const { isFollowing } = useWatchlist();
  const withHighlight = g.teams.findIndex((t) => t.categories.some((cat) => cat.athletes.some((x) => x.id === highlight)));
  const [tab, setTab] = useState(String(Math.max(0, withHighlight)));
  const team = g.teams[+tab];
  const isMine = (pid: string) => pid === highlight || isFollowing({ id: pid, league: g.league });
  if (!g.teams.some((t) => t.categories.length)) {
    return (
      <View style={s.card}>
        <T tone="muted">No box score available for this game.</T>
      </View>
    );
  }
  return (
    <>
      <FantasyBoard g={g} isMine={isMine} />
      <View style={s.card}>
        <Seg options={g.teams.map((t, i) => ({ key: String(i), label: t.team.abbreviation ?? t.team.name }))} value={tab} onChange={setTab} />
        {team?.categories.map((cat, i) => (
          <CategoryTable key={`${team.team.id}-${i}`} cat={cat} sport={g.sport} league={g.league} team={team.team} isMine={isMine} />
        ))}
      </View>
    </>
  );
}

/**
 * Trending (folds like Plays): one tab per team, its players ranked by how much they're doing in this game,
 * using the box-score impact that drives the Trending list (game score in basketball, fantasy-style elsewhere).
 */
function GameTrending({ g, highlight }: { g: BoxScore; highlight?: string }) {
  const teams = gameTrending(g);
  const [tab, setTab] = useState('0');
  if (!teams.some((t) => t.rows.length)) return null;
  const side = teams[+tab] ?? teams[0];
  const rows = side.rows.map((r) => {
    const a = r.athlete;
    const player: PlayerSummary = { id: a.id, sport: g.sport, league: g.league, name: a.name, shortName: a.shortName, headshot: a.headshot, position: a.position, jersey: a.jersey, team: side.team };
    return { player, score: r.score, stats: r.stats };
  });
  return (
    <Collapsible id="trending" title="Trending" note={g.state === 'in' ? 'Live' : undefined}>
      <Seg options={teams.map((t, i) => ({ key: String(i), label: t.team.abbreviation ?? t.team.name }))} value={tab} onChange={setTab} />
      <TrendingList key={tab} rows={rows} color={teamColor(side.team.color)} highlight={highlight} />
      <T size="xs" tone="dim" style={{ textAlign: 'center' }}>
        Ranked by impact in this game (the production score behind Trending), 100 = best in the game.
      </T>
    </Collapsible>
  );
}

/** Before the game: each squad ranked by the past week's trend score. */
function PreviewTrending({ g }: { g: BoxScore }) {
  const ids = g.teams.map((t) => t.team.id);
  const board = useAsync(() => api.teamTrending(g.league, ids), [g.league, ids.join(',')]);
  const [tab, setTab] = useState('0');
  const team = g.teams[+tab] ?? g.teams[0];
  if (!team || board.error) return null;
  const rows = board.data?.find((x) => x.teamId === team.team.id)?.players ?? [];
  return (
    <Collapsible id="trending" title="Trending" note="This week">
      <Seg options={g.teams.map((t, i) => ({ key: String(i), label: t.team.abbreviation ?? t.team.name }))} value={tab} onChange={setTab} />
      {board.data ? (
        <TrendingList key={tab} rows={rows} color={teamColor(team.team.color)} empty="No games for this team in the past week." />
      ) : (
        <T size="sm" tone="muted" style={{ textAlign: 'center', paddingVertical: 8 }}>
          Loading…
        </T>
      )}
      <T size="xs" tone="dim" style={{ textAlign: 'center' }}>
        Ranked by the week&apos;s Trending score (production over the last 7 days), 100 = best in the league.
      </T>
    </Collapsible>
  );
}

function FantasyBoard({ g, isMine }: { g: BoxScore; isMine: (id: string) => boolean }) {
  const [all, setAll] = useState(false);
  const rows = fantasyBoard(g);
  if (!rows.length) return null;
  const shown = all ? rows : rows.filter((r, i) => i < 8 || isMine(r.athlete.id));
  const live = g.state === 'in';
  return (
    <View style={[s.card, live && { borderColor: 'rgba(74,134,255,0.4)' }]}>
      <Row gap={6}>
        {live && <LiveDot />}
        <T bold size="lg">
          Fantasy points{live ? ' · live' : ''}
        </T>
      </Row>
      <View style={{ alignSelf: 'center', width: 170 + 54 * 3, maxWidth: '100%' }}>
      <Table
        head={['STD', 'HALF', 'PPR']}
        firstHead="Player"
        cellWidth={54}
        firstWidth={170}
        rows={shown.map(({ athlete: a, team, points }) => ({
          key: a.id,
          highlight: isMine(a.id),
          first: (
            <PressLink href={playerHref({ id: a.id, sport: g.sport, league: g.league })}>
                <T size="sm" bold numberOfLines={1}>
                  {a.shortName ?? a.name}{' '}
                  <T size="xs" tone="dim">
                    {[team.abbreviation, a.position].filter(Boolean).join(' · ')}
                  </T>
                </T>
              </PressLink>
          ),
          cells: [points.standard.toFixed(1), points.half.toFixed(1), points.ppr.toFixed(1)],
        }))}
      />
      </View>
      {rows.length > shown.length || all ? <Button title={all ? 'Show top players' : `Show all ${rows.length}`} size="sm" kind="ghost" onPress={() => setAll((v) => !v)} /> : null}
    </View>
  );
}

function CategoryTable({
  cat,
  sport,
  league,
  team,
  isMine,
}: {
  cat: BoxScoreCategory;
  sport: string;
  league: string;
  team: TeamRef;
  isMine: (id: string) => boolean;
}) {
  const splitBench = cat.athletes.some((a) => a.starter) && cat.athletes.some((a) => a.starter === false);
  const rows = cat.athletes.map((a, i) => {
    const p: PlayerSummary = { id: a.id, sport, league, name: a.name, shortName: a.shortName, headshot: a.headshot, position: a.position, jersey: a.jersey, team };
    const dnp = a.didNotPlay || !a.stats.length;
    return {
      key: a.id + i,
      highlight: isMine(a.id),
      divider: splitBench && i > 0 && cat.athletes[i - 1].starter && !a.starter ? 'Bench' : undefined,
      span: dnp ? (a.reason ? `DNP · ${a.reason.toLowerCase()}` : 'Did not play') : undefined,
      cells: a.stats,
      first: (
        <Row gap={6}>
          <FollowButton player={p} compact />
          <PressLink href={playerHref(p)} style={{ flex: 1 }}>
              <T size="sm" bold numberOfLines={1}>
                {a.shortName ?? a.name}
              </T>
              {a.position ? (
                <T size="xs" tone="dim">
                  {a.position}
                </T>
              ) : null}
            </PressLink>
        </Row>
      ),
    };
  });
  if (cat.totals) rows.push({ key: 'totals', highlight: false, divider: undefined, span: undefined, cells: cat.totals, first: <T size="sm" bold tone="muted">Team</T> });
  return (
    <View style={{ gap: 4, marginTop: 6 }}>
      {cat.name ? <SectionTitle>{cat.name}</SectionTitle> : null}
      <Table head={cat.labels} firstHead={splitBench ? 'Starters' : 'Player'} rows={rows} />
    </View>
  );
}

// ---------------------------------------------------------------- match preview

function MatchPreview({ g }: { g: BoxScore }) {
  const p = g.preview;
  const [away, home] = g.teams;
  const sides = g.teams.map((t, i) => ({ t, pv: p?.teams.find((x) => x.teamId === t.team.id) ?? p?.teams[i] }));
  const a = sides[0]?.pv?.winChance;
  const h = sides[1]?.pv?.winChance;
  return (
    <>
      <View style={s.card}>
        <GameBell g={g} />
        {away && home && a != null && h != null && (
          <View style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T size="sm">
                <T bold>{Math.round((a / (a + h || 100)) * 100)}%</T> {away.team.abbreviation}
              </T>
              <T size="xs" tone="dim">
                Win chance
              </T>
              <T size="sm">
                {home.team.abbreviation} <T bold>{Math.round((h / (a + h || 100)) * 100)}%</T>
              </T>
            </Row>
            <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: c.sunken }}>
              <View style={{ flex: a || 1, backgroundColor: matchupColors(away.team, home.team).away }} />
              <View style={{ flex: h || 1, backgroundColor: matchupColors(away.team, home.team).home }} />
            </View>
          </View>
        )}
        {p?.broadcast ? (
          <T size="sm" tone="muted">
            Watch: <T size="sm">{p.broadcast}</T>
          </T>
        ) : null}
        {p?.series ? (
          <T size="sm" tone="muted">
            Season series: <T size="sm">{p.series}</T>
          </T>
        ) : null}
      </View>
      {p?.headline ? (
        <View style={s.card}>
          <T bold size="lg">
            {p.headline}
          </T>
          {p.description ? (
            <T tone="muted" size="sm">
              {p.description}
            </T>
          ) : null}
        </View>
      ) : null}
      {sides.map(({ t, pv }) => (
        <TeamPanel key={t.team.id} t={t} pv={pv} league={g.league} color={matchupColors(g.teams[0]?.team, g.teams[1]?.team)[t.homeAway === 'home' ? 'home' : 'away']} />
      ))}
      <PreviewTrending g={g} />
      <Rosters g={g} />
    </>
  );
}

function TeamPanel({ t, pv, color, league }: { t: BoxScoreTeam; pv?: PreviewTeam; color: string; league: string }) {
  return (
    <View style={[s.card, { borderTopWidth: 3, borderTopColor: color }]}>
      <PressLink href={teamHref(league, t.team.id)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.6 : 1 })}>
        <TeamLogo src={t.team.logo} size={32} />
        <View style={{ flex: 1 }}>
          <T bold>
            {t.team.rank ? <T size="xs" tone="dim">{t.team.rank} </T> : null}
            {t.team.name || t.team.abbreviation} ›
          </T>
          <T size="xs" tone="muted">
            {[t.record, pv?.splitRecord && `${pv.splitRecord} ${t.homeAway === 'home' ? 'home' : 'away'}`].filter(Boolean).join(' · ')}
          </T>
        </View>
      </PressLink>
      {pv && pv.lastFive.length > 0 && (
        <>
          <SectionTitle>Last {pv.lastFive.length}</SectionTitle>
          <Row gap={5}>
            {pv.lastFive.map((e, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: 4,
                  borderRadius: 8,
                  backgroundColor: e.result === 'W' ? c.accentSoft : e.result === 'L' ? 'rgba(255,92,122,0.14)' : c.sunken,
                }}
              >
                <T bold size="sm" tone={e.result === 'W' ? 'win' : e.result === 'L' ? 'loss' : 'muted'}>
                  {e.result ?? '–'}
                </T>
                <T size="xs" tone="dim" numberOfLines={1}>
                  {e.atVs === '@' ? '@' : ''}
                  {e.opponent}
                </T>
              </View>
            ))}
          </Row>
        </>
      )}
      {pv && pv.leaders.length > 0 && (
        <>
          <SectionTitle>Season leaders</SectionTitle>
          {pv.leaders.map((l) => (
            <PreviewPlayer key={l.label} player={l.player}>
              <T size="sm">
                <T bold>{l.value}</T> <T size="xs" tone="muted">{l.label}</T>
              </T>
            </PreviewPlayer>
          ))}
        </>
      )}
      <SectionTitle>Injuries</SectionTitle>
      {pv && pv.injuries.length > 0 ? (
        pv.injuries.map((i) => (
          <PreviewPlayer key={i.player.id} player={i.player}>
            <T size="xs" bold tone={/out/i.test(i.status) ? 'loss' : 'warn'}>
              {i.status}
            </T>
          </PreviewPlayer>
        ))
      ) : (
        <T size="sm" tone="muted">
          None reported.
        </T>
      )}
    </View>
  );
}

function PreviewPlayer({ player, children }: { player: PlayerSummary; children?: React.ReactNode }) {
  return (
    <Row>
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
      {children}
      <FollowButton player={player} compact />
    </Row>
  );
}

function Rosters({ g }: { g: BoxScore }) {
  const [tab, setTab] = useState('0');
  const team = g.teams[+tab];
  const roster = useAsync(() => (team ? api.roster(g.league, team.team.id) : Promise.resolve(null)), [g.league, team?.team.id]);
  if (!team) return null;
  return (
    <View style={s.card}>
      <T bold size="lg">
        Rosters · track anyone
      </T>
      <Seg options={g.teams.map((t, i) => ({ key: String(i), label: t.team.abbreviation ?? t.team.name }))} value={tab} onChange={setTab} />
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
            {grp.players.map((pl) => (
              <PreviewPlayer key={pl.id} player={{ ...pl, team: pl.team ?? team.team }} />
            ))}
          </View>
        ))
      )}
    </View>
  );
}
