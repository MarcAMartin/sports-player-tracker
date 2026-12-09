import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { PlayerRef } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { Table } from '@/components/table';
import { s, SectionTitle, T } from '@/components/ui';
import { api } from '@/lib/api';
import { c } from '@/lib/theme';

/** Season-by-season career stats, one category at a time. Hidden when ESPN has none (e.g. soccer). */
export function CareerStats({ player }: { player: PlayerRef }) {
  const career = useAsync(() => api.career(player).catch(() => null), [player.sport, player.league, player.id]);
  const [tab, setTab] = useState(0);
  const cats = career.data?.categories ?? [];
  if (!career.loading && !cats.length) return null;
  const cat = cats[tab] ?? cats[0];
  return (
    <View style={s.card}>
      <SectionTitle>Career Stats</SectionTitle>
      {cats.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10, flexGrow: 0 }} contentContainerStyle={[s.seg, { alignSelf: 'flex-start' }]} accessibilityRole="tablist">
          {cats.map((k, i) => (
            <Pressable
              key={k.name}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === i }}
              onPress={() => setTab(i)}
              style={[s.segBtn, { flex: 0, paddingHorizontal: 14 }, tab === i && s.segBtnActive]}
            >
              <Text style={[s.segText, tab === i && { color: c.text }]} numberOfLines={1}>
                {k.title}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {cat ? (
        <Table
          head={cat.table.labels.slice(1)}
          firstWidth={96}
          rows={cat.table.rows.map((r, i) => ({
            key: r.name + i,
            bold: r.name === 'Career',
            first: (
              <View>
                <T size="sm" bold numberOfLines={1}>
                  {r.name}
                </T>
                {r.values[0] ? (
                  <T size="xs" tone="muted" numberOfLines={1}>
                    {r.values[0]}
                  </T>
                ) : null}
              </View>
            ),
            cells: r.values.slice(1),
          }))}
        />
      ) : (
        <T size="sm" tone="muted">
          Loading…
        </T>
      )}
    </View>
  );
}
