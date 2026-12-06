import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { c, themed } from '@/lib/theme';

/**
 * A stat table with a fixed first column and the rest scrolling sideways (phone-width box scores).
 * `rows[i].cells` are the values; `head` the column labels.
 */
export function Table({
  head,
  firstHead,
  rows,
  firstWidth = 150,
  cellWidth = 46,
  colWidths,
}: {
  head: string[];
  firstHead?: string;
  rows: { key: string; first: ReactNode; cells: (string | number)[]; highlight?: boolean; divider?: string; span?: string; bold?: boolean }[];
  firstWidth?: number;
  cellWidth?: number;
  /** Per-column widths (falls back to `cellWidth`). */
  colWidths?: number[];
}) {
  const w = (j: number) => colWidths?.[j] ?? cellWidth;
  const H = 38;
  const rowBg = (r: (typeof rows)[number], i: number) => (r.highlight ? 'rgba(74,134,255,0.10)' : i % 2 ? c.tint : 'transparent');
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: firstWidth }}>
        <View style={{ height: 28, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: c.border }}>
          <Text style={headText}>{firstHead ?? ''}</Text>
        </View>
        {rows.map((r, i) => (
          <View key={r.key}>
            {r.divider ? (
              <View style={{ height: 24, justifyContent: 'center' }}>
                <Text style={headText}>{r.divider}</Text>
              </View>
            ) : null}
            <View style={{ height: H, justifyContent: 'center', backgroundColor: rowBg(r, i), paddingRight: 4 }}>{r.first}</View>
          </View>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
        <View>
          <View style={{ height: 28, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.border }}>
            {head.map((h, i) => (
              <Text key={i} style={[headText, { width: w(i), textAlign: 'center' }]} numberOfLines={1}>
                {h}
              </Text>
            ))}
          </View>
          {rows.map((r, i) => (
            <View key={r.key}>
              {r.divider ? <View style={{ height: 24 }} /> : null}
              <View style={{ height: H, flexDirection: 'row', alignItems: 'center', backgroundColor: rowBg(r, i) }}>
                {r.span != null ? (
                  <Text style={{ color: c.textDim, fontSize: 12, paddingLeft: 6 }} numberOfLines={1}>
                    {r.span}
                  </Text>
                ) : (
                  r.cells.map((v, j) => (
                    <Text
                      key={j}
                      style={{ width: w(j), textAlign: 'center', color: c.text, fontSize: 12.5, fontWeight: r.bold ? '800' : '500', fontVariant: ['tabular-nums'] }}
                      numberOfLines={1}
                    >
                      {v}
                    </Text>
                  ))
                )}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const headText = themed(() => ({ color: c.textMuted, fontSize: 11, fontWeight: '800' as const, textTransform: 'uppercase' as const }));
