import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { findLeague, type PlayerSummary } from '@player-radar/shared';
import { usePlayerSearch } from '@player-radar/shared/react';
import { api } from '@/lib/api';
import { SearchIcon } from '../icons';
import { glass, glassBorder, GOLD, scannerText } from './colors';

/**
 * The name box over the camera, for a card that couldn't be read or matched: a clean, see-through
 * rounded field. Results show above it; tapping one opens the player sheet.
 */
export function ManualEntry({
  hint,
  autoFocus,
  onPick,
  onFocusChange,
  onClose,
}: {
  /** The name the scanner read but couldn't match, to start from. */
  hint?: string;
  autoFocus?: boolean;
  onPick: (player: PlayerSummary, all: PlayerSummary[]) => void;
  onFocusChange?: (focused: boolean) => void;
  onClose?: () => void;
}) {
  const [q, setQ] = useState(hint ?? '');
  const search = usePlayerSearch(api, q);
  const typed = q.trim().length >= 2;
  const results = search.results.slice(0, 6);
  return (
    <View style={{ width: '100%', gap: 8 }}>
      {typed && (
        <View style={styles.results}>
          {search.error ? (
            <Text style={styles.note}>{search.error.message}</Text>
          ) : results.length === 0 ? (
            <Text style={styles.note}>{search.loading || search.query !== q.trim() ? 'Searching…' : 'No players found. Check the spelling?'}</Text>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 250 }}>
              {results.map((p, i) => (
                <Pressable
                  key={`${p.league}:${p.id}`}
                  onPress={() => onPick(p, results)}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}${p.team?.name ? `, ${p.team.name}` : ''}`}
                  style={({ pressed }) => [styles.row, i > 0 && styles.rowBorder, pressed && { backgroundColor: 'rgba(255,255,255,0.06)' }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text style={styles.meta} numberOfLines={1}>
                      {[p.team?.name, p.position, findLeague(p.league)?.short].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Text style={{ color: GOLD, fontSize: 18, fontWeight: '700' }}>›</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      )}
      <View style={styles.field}>
        <SearchIcon color="rgba(243,246,251,0.7)" />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Type the player's name"
          placeholderTextColor="rgba(243,246,251,0.55)"
          autoFocus={autoFocus}
          autoCorrect={false}
          autoComplete="off"
          textContentType="none"
          autoCapitalize="words"
          returnKeyType="search"
          clearButtonMode="while-editing"
          keyboardAppearance="dark"
          onFocus={() => onFocusChange?.(true)}
          onBlur={() => onFocusChange?.(false)}
          style={styles.input}
          accessibilityLabel="Player name"
        />
        {search.loading && <ActivityIndicator size="small" color={GOLD} />}
        {onClose && (
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back to scanning">
            <Text style={{ color: 'rgba(243,246,251,0.75)', fontWeight: '700', fontSize: 13 }}>Scan</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    height: 52,
    borderRadius: 18,
    backgroundColor: glass,
    borderWidth: 1,
    borderColor: glassBorder,
  },
  input: { flex: 1, color: scannerText, fontSize: 16.5, letterSpacing: 0, height: 52 },
  results: { borderRadius: 18, backgroundColor: 'rgba(10,18,34,0.82)', borderWidth: 1, borderColor: glassBorder, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11, gap: 10 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.14)' },
  name: { color: scannerText, fontSize: 15.5, fontWeight: '700' },
  meta: { color: 'rgba(243,246,251,0.6)', fontSize: 12.5, marginTop: 1 },
  note: { color: 'rgba(243,246,251,0.75)', fontSize: 13.5, padding: 14 },
});
