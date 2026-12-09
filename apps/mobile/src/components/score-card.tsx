import { PressLink } from './press-link';
import { View } from 'react-native';
import { leagueLabel, type PlayerSummary, type ScoreboardGame, type ScoreboardTeam } from '@player-radar/shared';
import { gameHref } from '@/lib/links';
import { c } from '@/lib/theme';
import { Avatar, TeamLogo } from './avatar';
import { BetLine } from './bet-line';
import { LiveDot, Row, s, T } from './ui';

/** Start time in the viewer's time zone, or ESPN's status text once it starts. */
export function gameStatus(g: ScoreboardGame): string {
  if (g.state !== 'pre') return g.statusText;
  if (/postponed|canceled|cancelled|delayed|tbd/i.test(g.statusText)) return g.statusText;
  return new Date(g.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** One game on the Games tab: away over home, scores, status, TV and lines. */
/** `tag`: what the game is beyond the league, e.g. the college conference ("SEC", "Big Ten vs ACC"). */
export function ScoreCard({ g, tracked = [], showLeague = false, tag }: { g: ScoreboardGame; tracked?: PlayerSummary[]; showLeague?: boolean; tag?: string }) {
  const away = g.competitors.find((x) => x.homeAway === 'away') ?? g.competitors[0];
  const home = g.competitors.find((x) => x.homeAway === 'home') ?? g.competitors[1];
  const live = g.state === 'in';
  return (
    <PressLink href={gameHref({ sport: g.sport, league: g.league, eventId: g.eventId })} style={({ pressed }) => [s.card, { padding: 10, gap: 6 }, live && { borderColor: 'rgba(255,92,122,0.45)' }, pressed && { opacity: 0.8 }]}>
        <Row>
          <Row gap={5} style={{ flex: 1 }}>
            {live && <LiveDot />}
            <T size="xs" bold tone={live ? 'loss' : g.state === 'post' ? 'muted' : 'default'}>
              {gameStatus(g)}
            </T>
          </Row>
          {showLeague || g.broadcast || tag ? (
            <T size="xs" tone="dim" numberOfLines={1} style={{ maxWidth: '62%' }}>
              {tag ? (
                <T size="xs" bold tone="muted">
                  {tag}
                  {showLeague || g.broadcast ? ' · ' : ''}
                </T>
              ) : null}
              {[showLeague ? leagueLabel(g.league) : null, g.broadcast].filter(Boolean).join(' · ')}
            </T>
          ) : null}
        </Row>
        {[away, home].filter(Boolean).map((t) => (
          <TeamLine key={t!.id} t={t!} g={g} />
        ))}
        {g.odds && <BetLine game={{ state: g.state, competitors: g.competitors, odds: g.odds }} small />}
        {(g.note || tracked.length > 0) && (
          <Row style={{ flexWrap: 'wrap' }}>
            {tracked.length > 0 && (
              <Row gap={4}>
                {tracked.slice(0, 3).map((p) => (
                  <Avatar key={p.id} name={p.name} src={p.headshot} color={p.team?.color} size={20} />
                ))}
                <T size="xs" tone="accent" bold>
                  {tracked.length === 1 ? tracked[0].name : `${tracked.length} of your players`}
                </T>
              </Row>
            )}
            {g.note ? (
              <T size="xs" tone="dim" numberOfLines={1}>
                {g.note}
              </T>
            ) : null}
          </Row>
        )}
      </PressLink>
  );
}

function TeamLine({ t, g }: { t: ScoreboardTeam; g: ScoreboardGame }) {
  const lost = g.state === 'post' && t.winner === false;
  return (
    <Row style={{ opacity: lost ? 0.55 : 1 }}>
      <TeamLogo src={t.logo} size={22} />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        {t.rank ? (
          <T size="xs" tone="dim" bold>
            {t.rank}
          </T>
        ) : null}
        <T bold numberOfLines={1} style={{ flexShrink: 1 }}>
          {t.shortName ?? t.abbreviation ?? t.name}
        </T>
        {t.record ? (
          <T size="xs" tone="dim">
            {t.record}
          </T>
        ) : null}
      </View>
      {t.score != null && (
        <T bold="heavy" size="lg" style={{ color: lost ? c.textMuted : c.text }}>
          {t.score}
        </T>
      )}
    </Row>
  );
}

/** Live games first, then upcoming by start time, then finals. */
export function sortGames(games: ScoreboardGame[]): ScoreboardGame[] {
  const rank = { in: 0, pre: 1, post: 2 } as const;
  return [...games].sort((a, b) => rank[a.state] - rank[b.state] || a.date.localeCompare(b.date));
}

/** Map of `${league}:${teamId}` to the viewer's players on that team. */
export function trackedByTeam(players: PlayerSummary[]): Map<string, PlayerSummary[]> {
  const map = new Map<string, PlayerSummary[]>();
  for (const p of players) {
    if (!p.team?.id) continue;
    const k = `${p.league}:${p.team.id}`;
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  return map;
}

export function trackedIn(g: ScoreboardGame, byTeam: Map<string, PlayerSummary[]>): PlayerSummary[] {
  return g.competitors.flatMap((x) => byTeam.get(`${g.league}:${x.id}`) ?? []);
}
