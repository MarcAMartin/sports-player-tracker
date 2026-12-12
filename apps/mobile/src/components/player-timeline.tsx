import { PressLink } from './press-link';
import { ShimmerOutline } from './refresh-shimmer';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  boxScore,
  fantasyPoints,
  formatGameDate,
  leagueLabel,
  liveLine,
  timeAgo,
  type GameLines,
  type InjuryReport,
  type PlayerSummary,
  type TimelineEvent,
  type TodayGame,
} from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { api } from '@/lib/api';
import { gameHref, playerHref } from '@/lib/links';
import { c, themed } from '@/lib/theme';
import { Avatar, TeamLogo } from './avatar';
import { BetLine } from './bet-line';
import { InjuryTag, TodayCard } from './today-card';
import { UntrackButton, useUntrack } from './untrack';
import { Button, LiveBadge, Row, s, Seg, Stat, T } from './ui';

export interface PlayerGroup {
  player: PlayerSummary;
  games: TimelineEvent[];
  /** Current injury report (Out, Questionable…). */
  injury?: InjuryReport;
}

/** The status to flag next to a player: today's game status first (hurt in it, ruled out), else the injury report. */
function injuryLabel(group: PlayerGroup, game?: TodayGame): { label: string; out: boolean; detail?: string } | undefined {
  const g = game?.injury;
  if (g) return { label: g.inGame ? 'Injured' : g.status, out: g.severity === 'out', detail: g.detail };
  const r = group.injury;
  // Playing in today's game (has stats) beats an earlier report: it was a last-minute change.
  if (!r || (game && game.state !== 'pre' && game.stats.length)) return undefined;
  return { label: r.status, out: r.severity === 'out', detail: [r.side, r.type].filter(Boolean).join(' ') || undefined };
}

/** One tracked player on Player Watch: a slim row (compact) or a card with Previous / Upcoming tabs. */
export function PlayerTimeline({
  group,
  finals,
  live,
  liveGame,
  compact,
}: {
  group: PlayerGroup;
  finals: TodayGame[];
  live: boolean;
  liveGame?: TodayGame;
  compact: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<'previous' | 'upcoming'>('previous');
  const [open, setOpen] = useState(false);
  const { player, games } = group;
  const meta = [player.position, player.team?.abbreviation, leagueLabel(player.league)].filter(Boolean).join(' · ');
  const latestDate = [finals[0]?.date, games[0]?.date].filter((d): d is string => !!d).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  const teamColor = player.team?.color ? `#${player.team.color}` : undefined;
  const hurt = injuryLabel(group, liveGame ?? finals[0]);

  if (compact && !expanded) {
    return <CompactRow player={player} meta={meta} live={live} final={liveGame ?? finals[0]} last={games[0]} hurt={hurt} onExpand={() => setExpanded(true)} />;
  }

  return (
    <View style={[s.card, teamColor && { borderTopColor: teamColor, borderTopWidth: 3 }]}>
      <Row>
        <PressLink href={playerHref(player)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <View style={hurt?.out && { opacity: 0.55 }}>
              <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={46} />
            </View>
            <View style={{ flex: 1 }}>
              <Row gap={6}>
                <T bold size="lg" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {player.name}
                </T>
                {hurt && <InjuryTag label={hurt.label} out={hurt.out} />}
                {live && <LiveBadge />}
              </Row>
              <T tone="muted" size="xs" numberOfLines={1}>
                {meta}
                {latestDate ? ` · played ${timeAgo(latestDate)}` : ''}
              </T>
            </View>
          </PressLink>
        {compact ? <Button title="Less ▴" kind="ghost" size="sm" onPress={() => setExpanded(false)} /> : null}
        <UntrackButton player={player} />
      </Row>
      {hurt ? (
        <T size="sm" tone={hurt.out ? 'loss' : 'warn'}>
          <T size="sm" bold tone={hurt.out ? 'loss' : 'warn'}>
            {hurt.label}
          </T>
          {hurt.detail ? ` · ${hurt.detail}` : ''}
        </T>
      ) : null}
      <Seg
        options={[
          { key: 'previous', label: 'Previous' },
          { key: 'upcoming', label: 'Upcoming' },
        ]}
        value={tab}
        onChange={(t) => {
          setTab(t);
          setOpen(false);
        }}
      />
      {tab === 'previous' ? (
        <PreviousGames player={player} games={games} finals={finals} open={open} onToggle={() => setOpen((o) => !o)} />
      ) : (
        <UpcomingGames player={player} open={open} onToggle={() => setOpen((o) => !o)} />
      )}
    </View>
  );
}

function CompactRow({
  player,
  meta,
  live,
  final,
  last,
  hurt,
  onExpand,
}: {
  player: PlayerSummary;
  meta: string;
  live: boolean;
  final?: TodayGame;
  last?: TimelineEvent;
  hurt?: { label: string; out: boolean; detail?: string };
  onExpand: () => void;
}) {
  const mine = final?.competitors.find((x) => x.id === final.teamId);
  const opp = final?.competitors.find((x) => x.id !== final.teamId);
  const inGame = final?.state === 'in';
  const result = inGame ? `${mine?.score ?? ''}-${opp?.score ?? ''}` : final ? (mine?.winner == null ? '' : mine.winner ? 'W' : 'L') : (last?.game.result ?? '');
  const when = inGame ? final.statusText : final ? formatGameDate(final.date) : last ? formatGameDate(last.game.date) : '';
  const vs = final ? `${mine?.homeAway === 'away' ? '@' : 'vs'} ${opp?.abbreviation ?? ''}` : last ? `${last.game.atVs ?? ''} ${last.game.opponent?.abbreviation ?? ''}` : '';
  const showFantasy = player.sport === 'football' && !!final && !!fantasyPoints(final.stats);
  const fantasy = showFantasy ? fantasyPoints(final!.stats)! : undefined;
  // Today's game, when there is one, even with no stats yet: never last week's line next to today's score.
  const stats = final ? (final.stats[0] ? liveLine(final.stats[0].labels, final.stats[0].values, 4) : []) : last ? boxScore(last.labels, last.game.values, 4) : [];
  const teamColor = player.team?.color ? `#${player.team.color}` : c.border;
  const untrack = useUntrack();
  return (
    <View
      style={[
        s.card,
        { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderLeftWidth: 3, borderLeftColor: teamColor },
        inGame && { borderColor: 'rgba(255,92,122,0.45)', borderLeftColor: teamColor },
        hurt && { borderLeftColor: hurt.out ? c.loss : c.warn },
      ]}
    >
      <PressLink href={playerHref(player)} accessibilityLabel={`${player.name} profile`} hitSlop={6} style={hurt?.out ? { opacity: 0.55 } : undefined}>
          <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={38} />
        </PressLink>
      <Pressable style={{ flex: 1, gap: 2 }} onPress={onExpand} onLongPress={() => untrack(player)} accessibilityLabel={`Show ${player.name}'s games`}>
        <Row gap={6}>
          <T bold numberOfLines={1} style={{ flexShrink: 1 }}>
            {player.name}
          </T>
          {hurt && <InjuryTag label={hurt.label} out={hurt.out} />}
          {live && <LiveBadge />}
          <T tone="dim" size="xs" numberOfLines={1} style={{ flexShrink: 2 }}>
            {meta}
          </T>
        </Row>
        {when ? (
          <Row gap={6}>
            <T bold size="sm" tone={result === 'W' ? 'win' : result === 'L' ? 'loss' : inGame ? 'loss' : 'default'}>
              {result || '–'}
            </T>
            <T tone="muted" size="sm" numberOfLines={1} style={{ flexShrink: 1 }}>
              {when} {vs}
            </T>
          </Row>
        ) : (
          <T tone="muted" size="sm">
            No recent games
          </T>
        )}
        {when && (fantasy || stats.length > 0) ? (
          <Row gap={10} style={{ flexWrap: 'wrap' }}>
            {fantasy && (
              <T size="sm" tone={inGame ? 'accent' : 'default'}>
                <T bold="heavy" size="sm" tone={inGame ? 'accent' : 'default'}>
                  {fantasy.standard.toFixed(1)}
                </T>
                <T size="xs" tone="muted"> STD </T>
                <T bold="heavy" size="sm" tone={inGame ? 'accent' : 'default'}>
                  {fantasy.half.toFixed(1)}
                </T>
                <T size="xs" tone="muted"> HALF </T>
                <T bold="heavy" size="sm" tone={inGame ? 'accent' : 'default'}>
                  {fantasy.ppr.toFixed(1)}
                </T>
                <T size="xs" tone="muted"> PPR</T>
              </T>
            )}
            {(fantasy ? stats.slice(0, 2) : stats).map((st) => (
              <Stat key={st.label} value={st.value} label={st.label} />
            ))}
          </Row>
        ) : null}
      </Pressable>
      <Pressable onPress={onExpand} hitSlop={10} accessibilityLabel={`Show ${player.name}'s games`}>
        <T tone="muted" size="lg">
          ▾
        </T>
      </Pressable>
      <UntrackButton player={player} />
      <ShimmerOutline />
    </View>
  );
}

function MoreToggle({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
  if (count <= 1) return null;
  return (
    <Pressable onPress={onToggle} style={{ alignItems: 'center', paddingVertical: 6 }} accessibilityRole="button">
      <T tone="blue" size="sm" bold>
        {open ? 'Show less ▴' : `Show all ${count} games ▾`}
      </T>
    </Pressable>
  );
}

function PreviousGames({
  player,
  games,
  finals,
  open,
  onToggle,
}: {
  player: PlayerSummary;
  games: TimelineEvent[];
  finals: TodayGame[];
  open: boolean;
  onToggle: () => void;
}) {
  const finalIds = new Set(finals.map((g) => g.eventId));
  const older = games.filter((e) => !finalIds.has(e.game.eventId));
  const total = finals.length + older.length;
  const visible = open ? older : finals.length ? [] : older.slice(0, 1);
  const ids = visible.map((e) => e.game.eventId);
  const lines = useAsync(() => (ids.length ? api.lines(player.sport, player.league, ids) : Promise.resolve([])), [player.sport, player.league, ids.join(',')], {
    keepPrevious: true,
  });
  if (!total)
    return (
      <T tone="muted" size="sm">
        No recent games.
      </T>
    );
  const byId = new Map((lines.data ?? []).map((l) => [l.eventId, l]));
  return (
    <View style={{ gap: 6 }}>
      {(open ? finals : finals.slice(0, 1)).map((g) => (
        <TodayCard key={g.id} g={g} showPlayer={false} />
      ))}
      {visible.map((e) => (
        <GameRow key={e.id} e={e} lines={byId.get(e.game.eventId)} />
      ))}
      <MoreToggle count={total} open={open} onToggle={onToggle} />
    </View>
  );
}

function UpcomingGames({ player, open, onToggle }: { player: PlayerSummary; open: boolean; onToggle: () => void }) {
  const upcoming = useAsync(() => api.upcoming(player), [player.sport, player.league, player.id]);
  if (upcoming.error)
    return (
      <T tone="muted" size="sm">
        Couldn&apos;t load the schedule: {upcoming.error.message}
      </T>
    );
  if (!upcoming.data)
    return (
      <T tone="muted" size="sm">
        Loading schedule…
      </T>
    );
  if (!upcoming.data.length)
    return (
      <T tone="muted" size="sm">
        No upcoming games scheduled.
      </T>
    );
  const visible = open ? upcoming.data : upcoming.data.slice(0, 1);
  return (
    <View style={{ gap: 6 }}>
      {visible.map((g) => {
        const mine = g.competitors.find((x) => x.id === g.teamId);
        const opp = g.competitors.find((x) => x.id !== g.teamId);
        const d = new Date(g.date);
        const time = g.timeValid ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'TBD';
        return (
          <PressLink key={g.eventId} href={gameHref({ sport: player.sport, league: player.league, eventId: g.eventId }, player.id)} style={({ pressed }) => [rowStyle, pressed && { opacity: 0.75 }]}>
              <View style={[badge, { backgroundColor: c.accentSoft }]}>
                <T size="xs" tone="blue" bold>
                  {d.toLocaleDateString([], { weekday: 'short' })}
                </T>
                <T bold tone="blue">
                  {d.getDate()}
                </T>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Row gap={5}>
                  <T size="sm" bold>
                    {d.toLocaleDateString([], { month: 'short', day: 'numeric' })} · {time}
                  </T>
                  <T size="sm" tone="muted">
                    {mine?.homeAway === 'away' ? '@' : 'vs'}
                  </T>
                  <TeamLogo src={opp?.logo} size={16} />
                  <T size="sm">{opp?.abbreviation}</T>
                </Row>
                {g.broadcast || g.venue ? (
                  <T size="xs" tone="dim" numberOfLines={1}>
                    {[g.broadcast, g.venue].filter(Boolean).join(' · ')}
                  </T>
                ) : null}
                {g.odds ? (
                  <BetLine game={{ state: 'pre', competitors: g.competitors, odds: g.odds }} small />
                ) : (
                  <T size="xs" tone="dim">
                    Lines not posted yet
                  </T>
                )}
              </View>
              <T tone="dim">›</T>
            </PressLink>
        );
      })}
      <MoreToggle count={upcoming.data.length} open={open} onToggle={onToggle} />
    </View>
  );
}

function GameRow({ e, lines }: { e: TimelineEvent; lines?: GameLines }) {
  const g = e.game;
  const line = boxScore(e.labels, g.values, 5);
  const tone = g.result === 'W' ? 'win' : g.result === 'L' ? 'loss' : 'muted';
  return (
    <PressLink href={gameHref({ sport: e.player.sport, league: e.player.league, eventId: g.eventId }, e.player.id)} style={({ pressed }) => [rowStyle, pressed && { opacity: 0.75 }]}>
        <View style={[badge, { backgroundColor: tone === 'win' ? c.accentSoft : tone === 'loss' ? 'rgba(255,92,122,0.14)' : c.sunken }]}>
          <T bold tone={tone}>
            {g.result || '–'}
          </T>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Row gap={5} style={{ flexWrap: 'wrap' }}>
            <T size="xs" tone="muted">
              {formatGameDate(g.date)} · {g.atVs}
            </T>
            <TeamLogo src={g.opponent?.logo} size={14} />
            <T size="xs" tone="muted">
              {g.opponent?.abbreviation}
            </T>
            {g.score ? (
              <T size="xs" tone={tone} bold>
                · {g.score}
              </T>
            ) : null}
          </Row>
          <Row gap={10} style={{ flexWrap: 'wrap' }}>
            {line.map((st) => (
              <Stat key={st.label} value={st.value} label={st.label} />
            ))}
          </Row>
          {lines?.odds && <BetLine game={lines} small />}
        </View>
        <T tone="dim">›</T>
      </PressLink>
  );
}

const rowStyle = themed(() => ({
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 10,
  padding: 9,
  borderRadius: 11,
  backgroundColor: c.surfaceRaised,
  borderWidth: 1,
  borderColor: c.border,
}));
const badge = { width: 40, height: 40, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const };
