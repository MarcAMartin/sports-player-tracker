import { Link } from 'expo-router';
import { Pressable, View } from 'react-native';
import { describeGame, formatGameDate, leagueLabel, teamColor, type FeedCard as Card } from '@player-radar/shared';
import { playerHref } from '@/lib/links';
import { c } from '@/lib/theme';
import { Avatar } from './avatar';
import { FollowButton } from './follow-button';
import { Row, s, Stat, T } from './ui';

function lastGameLine(card: Card): { label: string; value: string }[] {
  const g = card.lastGame;
  const labels = card.lastGameLabels ?? [];
  if (!g) return [];
  const wanted = ['PTS', 'REB', 'AST', 'YDS', 'TD', 'CMP', 'G', 'A', 'H', 'HR', 'RBI', 'SOG', 'SV', 'REC'];
  const picks = wanted.map((w) => labels.indexOf(w)).filter((i) => i >= 0 && g.values[i] != null);
  const idx = picks.length ? picks.slice(0, 4) : labels.slice(0, 4).map((_, i) => i);
  return idx.map((i) => ({ label: labels[i], value: g.values[i] }));
}

/** A tracked player on the Tracker tab: one slim row (compact) or a card with season highlights. */
export function FeedCard({ card, compact }: { card: Card; compact: boolean }) {
  const { player, injury } = card;
  const color = teamColor(player.team?.color);
  const g = card.lastGame;
  const line = lastGameLine(card);
  const next = card.game && card.gameLabel?.toLowerCase().includes('next') ? card.game : null;
  const injuryColor = injury?.severity === 'out' ? c.loss : c.warn;
  const meta = [player.position, player.team?.abbreviation, leagueLabel(player.league)].filter(Boolean).join(' · ');

  return (
    <Link href={playerHref(player)} asChild>
      <Pressable
        style={({ pressed }) => [
          s.card,
          compact ? { padding: 10, gap: 4 } : { borderTopWidth: 3, borderTopColor: color },
          compact && { borderLeftWidth: 3, borderLeftColor: injury ? injuryColor : color },
          !compact && injury && { borderColor: injuryColor, borderTopColor: color },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Row gap={10}>
          <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={compact ? 38 : 50} />
          <View style={{ flex: 1, gap: 2 }}>
            <Row gap={6}>
              <T bold size={compact ? 'md' : 'lg'} numberOfLines={1} style={{ flexShrink: 1 }}>
                {player.name}
              </T>
              {injury && (
                <T size="xs" bold style={{ color: injuryColor }}>
                  {injury.status}
                </T>
              )}
            </Row>
            <T size="xs" tone="muted" numberOfLines={1}>
              {meta}
            </T>
            {compact && (
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {card.error ? (
                  <T size="sm" tone="muted">
                    Stats unavailable
                  </T>
                ) : g ? (
                  <>
                    <T size="sm" bold tone={g.result === 'W' ? 'win' : g.result === 'L' ? 'loss' : 'muted'}>
                      {g.result ?? '–'}
                    </T>
                    <T size="xs" tone="muted">
                      {formatGameDate(g.date)} {g.atVs} {g.opponent?.abbreviation}
                    </T>
                    {line.slice(0, 3).map((st) => (
                      <Stat key={st.label} value={st.value} label={st.label} />
                    ))}
                  </>
                ) : next ? (
                  <T size="xs" tone="muted" numberOfLines={1}>
                    Next: {describeGame(next)}
                  </T>
                ) : (
                  <T size="xs" tone="muted">
                    No recent games
                  </T>
                )}
              </Row>
            )}
          </View>
          <FollowButton player={player} compact />
        </Row>

        {!compact && (
          <>
            {injury && (
              <View style={{ padding: 8, borderRadius: 10, backgroundColor: injury.severity === 'out' ? 'rgba(255,92,122,0.12)' : 'rgba(255,194,75,0.12)', gap: 2 }}>
                <T size="sm" bold style={{ color: injuryColor }}>
                  {injury.status}
                  {injury.type ? ` · ${[injury.side, injury.type].filter(Boolean).join(' ')}` : ''}
                  {injury.returnDate ? ` · back ~${formatGameDate(injury.returnDate)}` : ''}
                </T>
                {injury.note ? (
                  <T size="xs" tone="muted" numberOfLines={3}>
                    {injury.note}
                  </T>
                ) : null}
              </View>
            )}
            {card.error ? (
              <T size="sm" tone="muted">
                Couldn&apos;t load latest stats: {card.error}
              </T>
            ) : (
              <>
                {card.highlights.length > 0 && (
                  <Row gap={6}>
                    {card.highlights.slice(0, 4).map((h) => (
                      <View key={h.name} style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 10, backgroundColor: c.sunken }}>
                        <T bold="heavy" size="lg">
                          {h.value}
                        </T>
                        <T size="xs" tone="muted">
                          {h.label}
                        </T>
                      </View>
                    ))}
                  </Row>
                )}
                {g && (
                  <Row gap={8} style={{ flexWrap: 'wrap' }}>
                    <T size="sm" bold tone={g.result === 'W' ? 'win' : g.result === 'L' ? 'loss' : 'muted'}>
                      {g.result ?? '–'}
                    </T>
                    <T size="xs" tone="muted">
                      {formatGameDate(g.date)} {g.atVs} {g.opponent?.abbreviation} {g.score}
                    </T>
                    {line.map((st) => (
                      <Stat key={st.label} value={st.value} label={st.label} />
                    ))}
                  </Row>
                )}
                {next && (
                  <T size="xs" tone="muted">
                    <T size="xs" tone="blue" bold>
                      NEXT{' '}
                    </T>
                    {describeGame(next)}
                  </T>
                )}
              </>
            )}
          </>
        )}
      </Pressable>
    </Link>
  );
}
