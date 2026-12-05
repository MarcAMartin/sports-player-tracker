import { Text, View } from 'react-native';
import { fantasyPoints, type TodayStatLine } from '@player-radar/shared';
import { c } from '@/lib/theme';
import { LiveDot } from './ui';

/** Standard, half-PPR and PPR fantasy points for a football player's game so far (updates live). */
export function FantasyLine({ stats, live, compact }: { stats: TodayStatLine[]; live?: boolean; compact?: boolean }) {
  const pts = fantasyPoints(stats);
  if (!pts) return null;
  const items = [
    ['STD', pts.standard],
    ['HALF', pts.half],
    ['PPR', pts.ppr],
  ] as const;
  if (compact) {
    return (
      <Text style={{ color: live ? c.accent : c.text, fontSize: 12.5, fontVariant: ['tabular-nums'] }}>
        {items.map(([label, v], i) => (
          <Text key={label}>
            {i > 0 ? '  ' : ''}
            <Text style={{ fontWeight: '800' }}>{v.toFixed(1)}</Text>
            <Text style={{ color: c.textMuted, fontSize: 10.5 }}> {label}</Text>
          </Text>
        ))}
      </Text>
    );
  }
  return (
    <View
      accessibilityLabel={`Fantasy points: ${pts.standard} standard, ${pts.half} half PPR, ${pts.ppr} PPR`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 10,
        backgroundColor: live ? 'rgba(43,245,166,0.10)' : c.sunken,
        borderWidth: 1,
        borderColor: live ? 'rgba(43,245,166,0.35)' : c.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {live && <LiveDot size={7} />}
        <Text style={{ color: c.textMuted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>Fantasy{live ? ' · live' : ''}</Text>
      </View>
      {items.map(([label, v]) => (
        <Text key={label} style={{ color: live ? c.accent : c.text, fontVariant: ['tabular-nums'], fontSize: 13 }}>
          <Text style={{ fontWeight: '800' }}>{v.toFixed(1)}</Text>
          <Text style={{ color: c.textMuted, fontSize: 10.5, fontWeight: '700' }}> {label}</Text>
        </Text>
      ))}
    </View>
  );
}
