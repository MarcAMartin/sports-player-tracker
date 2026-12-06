import { PressLink } from './press-link';
import { View } from 'react-native';
import { formatGameDate, leagueLabel, liveLine, type TodayGame } from '@player-radar/shared';
import { gameHref } from '@/lib/links';
import { c } from '@/lib/theme';
import { Avatar, TeamLogo } from './avatar';
import { BetLine } from './bet-line';
import { FantasyLine } from './fantasy-line';
import { useUntrack } from './untrack';
import { LiveDot, Row, s, Stat, T } from './ui';

/**
 * Score + the player's box-score line for a game today (live, final or upcoming).
 * Inside a player's card (`showPlayer` off) the header shows the date instead.
 */
export function TodayCard({ g, showPlayer = true, compact = false }: { g: TodayGame; showPlayer?: boolean; compact?: boolean }) {
  const { player } = g;
  const mine = g.competitors.find((x) => x.id === g.teamId);
  const result = g.state === 'post' && mine?.winner != null ? (mine.winner ? 'W' : 'L') : '';
  const away = g.competitors.find((x) => x.homeAway === 'away') ?? g.competitors[0];
  const home = g.competitors.find((x) => x.homeAway === 'home') ?? g.competitors[1];
  const time = g.state === 'pre' ? new Date(g.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : g.statusText;
  const live = g.state === 'in';
  const untrack = useUntrack();

  return (
    <PressLink href={gameHref({ sport: player.sport, league: player.league, eventId: g.eventId }, player.id)}
        onLongPress={showPlayer ? () => untrack(player) : undefined}
        style={({ pressed }) => [
          s.card,
          compact && { padding: 10, gap: 6 },
          live && { borderColor: 'rgba(255,92,122,0.45)' },
          !showPlayer && { backgroundColor: c.surfaceRaised },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Row>
          {showPlayer ? (
            <>
              <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={compact ? 32 : 40} />
              <View style={{ flex: 1 }}>
                <T bold numberOfLines={1}>
                  {player.name}
                </T>
                <T tone="muted" size="xs" numberOfLines={1}>
                  {[player.team?.abbreviation, leagueLabel(player.league)].filter(Boolean).join(' · ')}
                </T>
              </View>
            </>
          ) : (
            <T tone="muted" size="sm" style={{ flex: 1 }}>
              {formatGameDate(g.date)}
            </T>
          )}
          <Row gap={5}>
            {live && <LiveDot />}
            <T size="sm" bold tone={live ? 'loss' : result === 'W' ? 'win' : result === 'L' ? 'loss' : 'muted'}>
              {result ? `${result} · ` : ''}
              {time}
            </T>
          </Row>
        </Row>

        <Row gap={14}>
          {[away, home].filter(Boolean).map((t, i) => (
            <Row key={t!.id ?? i} gap={6}>
              <TeamLogo src={t!.logo} size={20} />
              <T size="sm" bold={t!.id === g.teamId} tone={t!.id === g.teamId ? 'default' : 'muted'}>
                {t!.abbreviation}
              </T>
              {t!.score != null && (
                <T bold="heavy" size="lg">
                  {t!.score}
                </T>
              )}
            </Row>
          ))}
        </Row>

        {g.state === 'pre' ? null : g.didNotPlay ? (
          <T tone="muted" size="sm">
            Did not play
          </T>
        ) : g.stats.length ? (
          g.stats.map((line, i) => (
            <View key={i} style={{ gap: 2 }}>
              {line.category && g.stats.length > 1 && (
                <T tone="dim" size="xs" bold style={{ textTransform: 'uppercase' }}>
                  {line.category}
                </T>
              )}
              <Row gap={10} style={{ flexWrap: 'wrap' }}>
                {liveLine(line.labels, line.values, g.stats.length > 1 ? 4 : 6).map((st) => (
                  <Stat key={st.label} value={st.value} label={st.label} />
                ))}
              </Row>
            </View>
          ))
        ) : (
          <T tone="muted" size="sm">
            {live ? 'No stats yet' : 'No box score available'}
          </T>
        )}
        {player.sport === 'football' && g.state !== 'pre' && <FantasyLine stats={g.stats} live={live} />}
        <BetLine game={g} small={compact} />
      </PressLink>
  );
}
