import { Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { buildRadar, describeGame, leagueLabel, teamColor } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { Avatar, TeamLogo } from '@/components/avatar';
import { Card } from '@/components/card';
import { FollowButton } from '@/components/follow-button';
import { GameLogBars } from '@/components/gamelog-bars';
import { Highlights } from '@/components/highlights';
import { NewsRow } from '@/components/news-row';
import { RadarChart } from '@/components/radar-chart';
import { Screen } from '@/components/screen';
import { ErrorView, Loading } from '@/components/states';
import { T } from '@/components/text';
import { api } from '@/lib/api';
import { openUrl } from '@/lib/open-url';
import { palette } from '@/lib/theme';

export default function PlayerScreen() {
  const { sport, league, id } = useLocalSearchParams<{ sport: string; league: string; id: string }>();
  const ref = { sport, league, id };
  const player = useAsync(() => api.player(ref), [sport, league, id]);
  const log = useAsync(() => api.gamelog(ref).catch(() => null), [sport, league, id]);

  if (player.error) return <ErrorView error={player.error} onRetry={player.reload} />;
  if (player.loading || !player.data) return <Loading label="Loading player" />;

  const p = player.data;
  const color = teamColor(p.team?.color);
  const bio = (
    [
      ['Age', p.age],
      ['Height', p.height],
      ['Weight', p.weight],
      ['Born', p.birthPlace],
      ['Experience', p.experience],
      ['Draft', p.draft],
    ] as [string, string | number | undefined][]
  ).filter(([, v]) => v != null && v !== '');

  return (
    <Screen tab={false} refreshing={player.loading} onRefresh={() => (player.reload(), log.reload())}>
      <Stack.Screen options={{ title: p.shortName ?? p.name }} />

      <View style={[styles.hero, { borderColor: color, backgroundColor: `${color}26` }]}>
        <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={96} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.eyebrow}>
            <TeamLogo src={p.team?.logo} size={16} />
            <T variant="small" numberOfLines={1}>
              {p.team?.name} · {leagueLabel(p.league)}
            </T>
          </View>
          <T variant="title" style={{ fontSize: 26 }} numberOfLines={2}>
            {p.name}
          </T>
          <T variant="muted">{[p.position, p.jersey && `#${p.jersey}`].filter(Boolean).join(' · ')}</T>
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            <FollowButton player={p} />
          </View>
        </View>
      </View>

      {p.highlights.length > 0 && (
        <Card title={p.highlightsTitle ?? 'Season'}>
          <Highlights items={p.highlights} big />
        </Card>
      )}

      {buildRadar(p.stats) && (
        <Card title="Radar · season vs career">
          <RadarChart stats={p.stats} />
        </Card>
      )}

      {log.data && log.data.games.length > 0 && (
        <Card title={`Last ${Math.min(10, log.data.games.length)} games`}>
          <GameLogBars log={log.data} />
        </Card>
      )}

      {p.game && (
        <Card title={p.gameLabel ?? 'Game'}>
          <Pressable onPress={() => openUrl(p.game?.url)} style={styles.game}>
            {p.game.competitors.map((c) => (
              <View key={c.abbreviation ?? c.name} style={styles.team}>
                <TeamLogo src={c.logo} size={40} />
                <T style={{ fontWeight: '700', color: palette.textMuted }}>{c.abbreviation}</T>
                {p.game?.state !== 'pre' && (
                  <T style={{ fontSize: 26, fontWeight: '800', color: c.winner ? palette.accent : palette.text }}>{c.score}</T>
                )}
              </View>
            ))}
          </Pressable>
          <T variant="small" style={{ textAlign: 'center' }}>
            {describeGame(p.game)}
          </T>
        </Card>
      )}

      {bio.length > 0 && (
        <Card title="Bio">
          <View style={styles.bio}>
            {bio.map(([k, v]) => (
              <View key={k} style={styles.bioItem}>
                <T variant="label" style={{ fontSize: 10 }}>
                  {k}
                </T>
                <T style={{ fontWeight: '600' }}>{v}</T>
              </View>
            ))}
          </View>
        </Card>
      )}

      {p.news.length > 0 && (
        <View>
          <T variant="label" style={{ paddingHorizontal: 16, marginBottom: 4 }}>
            Latest news
          </T>
          {p.news.map((n) => (
            <NewsRow key={n.id} item={n} />
          ))}
        </View>
      )}

      {p.espnUrl && (
        <Pressable onPress={() => openUrl(p.espnUrl)} style={{ alignItems: 'center', padding: 8 }}>
          <T style={{ color: palette.accent2, fontWeight: '700' }}>Full ESPN profile ↗</T>
        </Pressable>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, marginHorizontal: 16, padding: 18, borderRadius: 20, borderWidth: 1 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  game: { flexDirection: 'row', justifyContent: 'space-around', padding: 12, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.3)' },
  team: { alignItems: 'center', gap: 4 },
  bio: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  bioItem: { width: '50%', gap: 2 },
});
