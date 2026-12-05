import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LEAGUES } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { TeamLogo } from '@/components/avatar';
import { Chips } from '@/components/chips';
import { Screen } from '@/components/screen';
import { ErrorView, Loading } from '@/components/states';
import { T } from '@/components/text';
import { api } from '@/lib/api';
import { palette } from '@/lib/theme';

const OPTIONS = LEAGUES.map((l) => ({ key: l.key, label: l.short }));

export default function BrowseScreen() {
  const [league, setLeague] = useState('nba');
  const teams = useAsync(() => api.teams(league), [league]);

  return (
    <Screen title="Browse">
      <Chips options={OPTIONS} value={league} onChange={setLeague} />
      {teams.error ? (
        <ErrorView error={teams.error} onRetry={teams.reload} />
      ) : teams.loading ? (
        <Loading label="Loading teams" />
      ) : (
        <View style={styles.grid}>
          {teams.data?.map((t) => (
              <Pressable key={t.id} onPress={() => router.push({ pathname: '/team/[league]/[id]', params: { league, id: t.id } })} style={({ pressed }) => [styles.tile, pressed && { borderColor: palette.accent }]}>
                <TeamLogo src={t.logo} size={40} />
                <T variant="small" style={styles.name} numberOfLines={2}>
                  {t.name}
                </T>
              </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 8 },
  tile: {
    width: '31.5%',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surface,
  },
  name: { color: palette.text, fontWeight: '600', textAlign: 'center' },
});
