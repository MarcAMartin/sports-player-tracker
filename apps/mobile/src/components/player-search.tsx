import { PressLink } from './press-link';
import { useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { leagueLabel } from '@player-radar/shared';
import { usePlayerSearch } from '@player-radar/shared/react';
import { api } from '@/lib/api';
import { playerHref } from '@/lib/links';
import { c } from '@/lib/theme';
import { Avatar } from './avatar';
import { FollowButton } from './follow-button';
import { SearchIcon } from './icons';
import { Row, s, T } from './ui';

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
              <Row key={`${p.league}:${p.id}`} style={{ padding: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                <PressLink href={playerHref(p)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={36} />
                    <View style={{ flex: 1 }}>
                      <T bold numberOfLines={1}>
                        {p.name}
                      </T>
                      <T size="xs" tone="muted" numberOfLines={1}>
                        {[p.position, p.team?.abbreviation ?? p.team?.name, leagueLabel(p.league)].filter(Boolean).join(' · ')}
                      </T>
                    </View>
                  </PressLink>
                <FollowButton player={p} compact />
              </Row>
            ))
          )}
        </View>
      )}
    </View>
  );
}
