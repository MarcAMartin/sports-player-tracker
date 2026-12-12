import { PressLink } from './press-link';
import { ShimmerOutline } from './refresh-shimmer';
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
  const inj = g.injury;
  const out = inj?.severity === 'out';

  return (
    <PressLink href={gameHref({ sport: player.sport, league: player.league, eventId: g.eventId }, player.id)}
        onLongPress={showPlayer ? () => untrack(player) : undefined}
        style={({ pressed }) => [
          s.card,
          compact && { padding: 10, gap: 6 },
          live && { borderColor: 'rgba(255,92,122,0.45)' },
          out && { borderColor: c.border },
          !showPlayer && { backgroundColor: c.surfaceRaised },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Row>
          {showPlayer ? (
            // Tapping the player (not the score) opens the game with their line and fantasy points on top.
            <PressLink
              href={gameHref({ sport: player.sport, league: player.league, eventId: g.eventId }, player.id, true)}
              accessibilityLabel={`${player.name} in this game`}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <View style={out && { opacity: 0.5 }}>
                <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={compact ? 32 : 40} />
              </View>
              <View style={{ flex: 1 }}>
                <Row gap={6}>
                  <T bold numberOfLines={1} style={{ flexShrink: 1 }}>
                    {player.name}
                  </T>
                  {inj ? <InjuryTag label={inj.inGame ? 'Injured' : inj.status} out={out} /> : null}
                </Row>
                <T tone="muted" size="xs" numberOfLines={1}>
                  {[player.team?.abbreviation, leagueLabel(player.league)].filter(Boolean).join(' · ')}
                </T>
              </View>
            </PressLink>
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

        {inj ? (
          <View
            style={{
              flexDirection: 'row',
              gap: 6,
              paddingVertical: 6,
              paddingHorizontal: 9,
              borderRadius: 9,
              borderWidth: 1,
              borderColor: out ? 'rgba(255,92,122,0.35)' : 'rgba(255,194,75,0.35)',
              backgroundColor: out ? 'rgba(255,92,122,0.12)' : 'rgba(255,194,75,0.12)',
            }}
          >
            <T size="sm" tone={out ? 'loss' : 'warn'} style={{ flexShrink: 1 }}>
              <T size="sm" bold tone={out ? 'loss' : 'warn'}>
                {inj.inGame ? 'Injured in this game' : out ? `${inj.status} for this game` : inj.status}
              </T>
              {inj.detail ? ` · ${inj.detail}` : ''}
            </T>
          </View>
        ) : null}

        {g.state === 'pre' || (out && !g.stats.length) ? null : g.didNotPlay ? (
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
        <ShimmerOutline />
      </PressLink>
  );
}

/** Small red (out) / yellow (questionable) status pill next to a player's name. */
export function InjuryTag({ label, out }: { label: string; out: boolean }) {
  return (
    <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: out ? 'rgba(255,92,122,0.18)' : 'rgba(255,194,75,0.18)' }}>
      <T size="xs" bold tone={out ? 'loss' : 'warn'} numberOfLines={1}>
        {label.toUpperCase()}
      </T>
    </View>
  );
}
