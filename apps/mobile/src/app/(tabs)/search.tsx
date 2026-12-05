import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { LEAGUES } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { Chips } from '@/components/chips';
import { PlayerRow } from '@/components/player-row';
import { Screen } from '@/components/screen';
import { Empty, ErrorView, Loading } from '@/components/states';
import { T } from '@/components/text';
import { api } from '@/lib/api';
import { palette } from '@/lib/theme';

const LEAGUE_OPTIONS = [{ key: '', label: 'All' }, ...LEAGUES.map((l) => ({ key: l.key, label: l.short }))];

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState(params.q ?? '');
  const [query, setQuery] = useState(params.q ?? '');
  const [league, setLeague] = useState('');

  // Suggestions on the Radar tab deep-link here with ?q=.
  const [lastParam, setLastParam] = useState(params.q);
  if (params.q !== lastParam) {
    setLastParam(params.q);
    setText(params.q ?? '');
    setQuery(params.q ?? '');
  }

  useEffect(() => {
    const t = setTimeout(() => setQuery(text), 300);
    return () => clearTimeout(t);
  }, [text]);

  const q = query.trim();
  const results = useAsync(() => (q.length >= 2 ? api.search(q, league || undefined) : Promise.resolve([])), [q, league]);

  return (
    <Screen title="Search">
      <View style={styles.inputWrap}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Search any athlete"
          placeholderTextColor={palette.textDim}
          style={styles.input}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
      <Chips options={LEAGUE_OPTIONS} value={league} onChange={setLeague} />
      {q.length < 2 ? (
        <Empty title="Find a player">
          <T variant="muted" style={{ textAlign: 'center' }}>
            NBA, WNBA, NFL, MLB, NHL, college and soccer leagues worldwide.
          </T>
        </Empty>
      ) : results.error ? (
        <ErrorView error={results.error} onRetry={results.reload} />
      ) : results.loading ? (
        <Loading label="Searching" />
      ) : results.data?.length ? (
        <View>
          {results.data.map((p) => (
            <PlayerRow key={`${p.league}:${p.id}`} player={p} />
          ))}
        </View>
      ) : (
        <Empty title={`No players found for “${q}”`} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  inputWrap: { paddingHorizontal: 16 },
  input: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: palette.text,
    fontSize: 17,
  },
});
