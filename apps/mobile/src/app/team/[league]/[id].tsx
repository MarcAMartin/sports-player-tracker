import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useAsync } from '@player-radar/shared/react';
import { PlayerRow } from '@/components/player-row';
import { Screen } from '@/components/screen';
import { ErrorView, Loading } from '@/components/states';
import { T } from '@/components/text';
import { api } from '@/lib/api';

export default function TeamScreen() {
  const { league, id } = useLocalSearchParams<{ league: string; id: string }>();
  const roster = useAsync(() => api.roster(league, id), [league, id]);

  return (
    <Screen tab={false}>
      <Stack.Screen options={{ title: roster.data?.team.name ?? 'Roster' }} />
      {roster.error ? (
        <ErrorView error={roster.error} onRetry={roster.reload} />
      ) : roster.loading || !roster.data ? (
        <Loading label="Loading roster" />
      ) : (
        roster.data.groups.map((g) => (
          <View key={g.name} style={{ gap: 4 }}>
            {roster.data!.groups.length > 1 && (
              <T variant="label" style={{ paddingHorizontal: 16, paddingTop: 8 }}>
                {g.name}
              </T>
            )}
            {g.players.map((p) => (
              <PlayerRow key={p.id} player={p} />
            ))}
          </View>
        ))
      )}
    </Screen>
  );
}
