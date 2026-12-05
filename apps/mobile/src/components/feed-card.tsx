import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { describeGame, formatGameDate, leagueLabel, teamColor, type FeedCard as Card } from '@player-radar/shared';
import { playerHref } from '@/lib/links';
import { palette } from '@/lib/theme';
import { Avatar } from './avatar';
import { FollowButton } from './follow-button';
import { Highlights } from './highlights';
import { T } from './text';

const BOX_SCORE = ['PTS', 'REB', 'AST', 'YDS', 'TD', 'CMP', 'G', 'A', 'H', 'HR', 'RBI', 'SOG', 'SV', 'REC'];

export function FeedCard({ card }: { card: Card }) {
  const { player, lastGame } = card;
  const color = teamColor(player.team?.color);
  const labels = card.lastGameLabels ?? [];
  const line = BOX_SCORE.map((w) => labels.indexOf(w))
    .filter((i) => i >= 0 && lastGame?.values[i] != null)
    .slice(0, 4);

  return (
      <Pressable onPress={() => router.push(playerHref(player))} style={({ pressed }) => [styles.card, { borderTopColor: color }, pressed && { opacity: 0.85 }]}>
        <View style={styles.head}>
          <Avatar name={player.name} src={player.headshot} color={player.team?.color} size={56} />
          <View style={{ flex: 1 }}>
            <T variant="heading" numberOfLines={1}>
              {player.name}
            </T>
            <T variant="muted">{[player.position, player.team?.abbreviation, leagueLabel(player.league)].filter(Boolean).join(' · ')}</T>
          </View>
          <FollowButton player={player} compact />
        </View>

        {card.error ? (
          <T variant="small">Couldn&apos;t load latest stats: {card.error}</T>
        ) : (
          <>
            {card.highlights.length > 0 && <Highlights items={card.highlights} />}
            {lastGame && (
              <View style={styles.lastGame}>
                <View style={styles.result}>
                  <T style={{ fontWeight: '800', color: lastGame.result === 'W' ? palette.win : lastGame.result === 'L' ? palette.loss : palette.text }}>
                    {lastGame.result ?? '–'}
                  </T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="small">
                    {formatGameDate(lastGame.date)} {lastGame.atVs} {lastGame.opponent?.abbreviation} {lastGame.score}
                  </T>
                  <T variant="muted">
                    {line.map((i) => (
                      <T key={i} variant="muted">
                        <T style={{ fontWeight: '800' }}>{lastGame.values[i]}</T> {labels[i]}
                        {'   '}
                      </T>
                    ))}
                  </T>
                </View>
              </View>
            )}
            {card.game && card.gameLabel?.toLowerCase().includes('next') && (
              <T variant="small">
                <T style={styles.next}> NEXT </T> {describeGame(card.game)}
              </T>
            )}
            {card.news && (
              <T variant="small" numberOfLines={2}>
                📰 {card.news.headline}
              </T>
            )}
          </>
        )}
      </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, borderTopWidth: 3, borderRadius: 16, padding: 16, gap: 12, marginHorizontal: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lastGame: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.3)' },
  result: { width: 32, height: 32, borderRadius: 8, backgroundColor: palette.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  next: { backgroundColor: palette.accent2, color: '#fff', fontWeight: '800', fontSize: 10, overflow: 'hidden', borderRadius: 6 },
});
