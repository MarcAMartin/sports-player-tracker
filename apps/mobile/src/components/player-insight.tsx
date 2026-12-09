import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { PlayerRef } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { s, SectionTitle, T } from '@/components/ui';
import { api } from '@/lib/api';
import { c } from '@/lib/theme';

const ARROW = { up: '▲', down: '▼', steady: '▶' } as const;

/** StatLine Player Insight: a collapsible paragraph on form, profile and buzz. Hidden if it fails to load. */
export function PlayerInsight({ player }: { player: PlayerRef }) {
  const insight = useAsync(() => api.insight(player).catch(() => null), [player.sport, player.league, player.id]);
  const [open, setOpen] = useState(false);
  const i = insight.data;
  if (!insight.loading && !i) return null;
  const tone = i?.trend === 'up' ? c.win : i?.trend === 'down' ? c.loss : c.textMuted;
  return (
    <View style={s.card}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`StatLine Player Insight${i ? `, ${i.label}` : ''}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
      >
        <View style={{ flex: 1 }}>
          <SectionTitle>StatLine Player Insight</SectionTitle>
        </View>
        {i ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: tone + '59', backgroundColor: tone + '24' }}>
            <T size="xs" bold style={{ color: tone }}>
              {ARROW[i.trend]} {i.label}
            </T>
          </View>
        ) : (
          <T size="sm" tone="muted">Loading…</T>
        )}
        <T size="lg" tone="muted" style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          ›
        </T>
      </Pressable>
      {open && i && <T style={{ lineHeight: 21 }}>{i.text}</T>}
    </View>
  );
}
