import { useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { usePlayerSearch } from '@player-radar/shared/react';
import { api } from '@/lib/api';
import { c } from '@/lib/theme';
import { SearchIcon } from './icons';
import { PlayerRow } from './player-row';
import { s, T } from './ui';

/** Search-as-you-type for players, with a + to track each result. */
export function PlayerSearch({ autoFocus }: { autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const search = usePlayerSearch(api, q);
  const typed = q.trim().length >= 2;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.surface, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12 }}>
        <SearchIcon color={c.textMuted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search players"
          placeholderTextColor={c.textDim}
          autoFocus={autoFocus}
          autoCorrect={false}
          autoComplete="off"
          textContentType="none"
          autoCapitalize="words"
          returnKeyType="search"
          clearButtonMode="while-editing"
          // letterSpacing is set on purpose: left unset, iOS release builds sometimes draw the
          // placeholder's first frame with wide letter spacing ("S e a r c h") right after launch.
          style={{ flex: 1, color: c.text, fontSize: 16, letterSpacing: 0, height: 46 }}
          accessibilityLabel="Search players"
        />
        {search.loading && <ActivityIndicator size="small" color={c.accent} />}
      </View>
      {typed && (
        <View style={[s.card, { padding: 4, gap: 0 }]}>
          {search.error ? (
            <T tone="loss" size="sm" style={{ padding: 10 }}>
              {search.error.message}
            </T>
          ) : search.results.length === 0 ? (
            <T tone="muted" size="sm" style={{ padding: 10 }}>
              {search.loading || search.query !== q.trim() ? 'Searching…' : 'No players found'}
            </T>
          ) : (
            search.results.slice(0, 12).map((p, i) => (
              <PlayerRow key={`${p.league}:${p.id}`} player={p} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.border }} />
            ))
          )}
        </View>
      )}
    </View>
  );
}
