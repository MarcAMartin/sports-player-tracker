import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { boxScore, leagueLabel, timeAgo, type TimelineEvent } from '@player-radar/shared';
import { playerHref } from '@/lib/links';
import { openUrl } from '@/lib/open-url';
import { palette } from '@/lib/theme';
import { Avatar, TeamLogo } from './avatar';
import { T } from './text';

export function TimelineItem({ e }: { e: TimelineEvent }) {
  if (e.type === 'news' && e.news) {
    const n = e.news;
    return (
      <Pressable onPress={() => openUrl(n.url)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <View style={[styles.dot, { backgroundColor: palette.warn }]} />
        <Avatar name={e.player.name} src={e.player.headshot} color={e.player.team?.color} size={40} />
        <View style={styles.body}>
          <T variant="small" numberOfLines={1}>
            📰 {e.player.name} · {timeAgo(n.published)}
          </T>
          <T style={{ fontWeight: '700', lineHeight: 20 }} numberOfLines={3}>
            {n.headline}
          </T>
        </View>
        {n.image && <Image source={n.image} style={styles.thumb} contentFit="cover" />}
      </Pressable>
    );
  }

  const g = e.game!;
  const resultColor = g.result === 'W' ? palette.win : g.result === 'L' ? palette.loss : palette.text;
  return (
    <Pressable onPress={() => router.push(playerHref(e.player))} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={[styles.dot, { backgroundColor: g.result === 'W' ? palette.win : g.result === 'L' ? palette.loss : palette.accent2 }]} />
      <Avatar name={e.player.name} src={e.player.headshot} color={e.player.team?.color} size={40} />
      <View style={styles.body}>
        <T style={{ fontWeight: '700' }} numberOfLines={1}>
          {e.player.name}
        </T>
        <View style={styles.meta}>
          <T variant="small">{g.atVs}</T>
          <TeamLogo src={g.opponent?.logo} size={14} />
          <T variant="small">{g.opponent?.abbreviation} ·</T>
          <T variant="small" style={{ color: resultColor, fontWeight: '700' }}>
            {g.result} {g.score}
          </T>
          <T variant="small">· {leagueLabel(e.player.league)}</T>
        </View>
        <View style={styles.stats}>
          {boxScore(e.labels, g.values, 4).map((s) => (
            <T key={s.label} variant="muted">
              <T style={{ fontWeight: '800' }}>{s.value}</T> {s.label}
            </T>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginLeft: 14,
    marginRight: 16,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surface,
  },
  pressed: { opacity: 0.8 },
  dot: { position: 'absolute', left: -21, top: '50%', width: 10, height: 10, marginTop: -5, borderRadius: 5, borderWidth: 2, borderColor: palette.bg },
  body: { flex: 1, gap: 4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  thumb: { width: 64, height: 44, borderRadius: 8, backgroundColor: palette.surfaceRaised },
});
