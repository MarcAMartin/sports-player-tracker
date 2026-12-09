import { useState } from 'react';
import { View } from 'react-native';
import type { PlayerSummary, TrendingStat } from '@player-radar/shared';
import { useWatchlist } from '@player-radar/shared/react';
import { Avatar } from '@/components/avatar';
import { FollowButton } from '@/components/follow-button';
import { PressLink } from '@/components/press-link';
import { Button, Row, T } from '@/components/ui';
import { playerHref } from '@/lib/links';
import { c } from '@/lib/theme';

export interface TrendRow {
  player: PlayerSummary;
  /** 0-100. */
  score: number;
  stats: TrendingStat[];
}

/** A squad ranked by trend score: rank, face, key stats, score bar, Track. Top 8 with "Show all". */
export function TrendingList({ rows, color, highlight, empty }: { rows: TrendRow[]; color: string; highlight?: string; empty?: string }) {
  const { isFollowing } = useWatchlist();
  const [all, setAll] = useState(false);
  if (!rows.length)
    return (
      <T size="sm" tone="muted" style={{ textAlign: 'center', paddingVertical: 8 }}>
        {empty ?? 'No one has played yet.'}
      </T>
    );
  const shown = all ? rows : rows.slice(0, 8);
  return (
    <>
      <View>
        {shown.map(({ player: p, score, stats }, i) => {
          const mine = p.id === highlight || isFollowing(p);
          return (
            <Row
              key={p.id}
              gap={10}
              style={[{ paddingVertical: 8, paddingHorizontal: 4, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }, mine && { backgroundColor: c.accentSoft, borderRadius: 8 }]}
            >
              <T bold tone={i < 3 ? 'accent' : 'muted'} style={{ width: 22, textAlign: 'center' }}>
                {i + 1}
              </T>
              <PressLink href={playerHref(p)} style={{ flex: 1 }}>
                <Row gap={10}>
                  <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={36} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size="sm" bold numberOfLines={1}>
                      {p.shortName ?? p.name}{' '}
                      <T size="xs" tone="dim">
                        {p.position ?? ''}
                      </T>
                    </T>
                    <T size="xs" tone="muted" numberOfLines={1}>
                      {stats.map((x) => `${x.value} ${x.label}`).join(' · ')}
                    </T>
                  </View>
                </Row>
              </PressLink>
              <View style={{ width: 54, gap: 3, alignItems: 'flex-end' }}>
                <T size="sm" bold style={{ fontVariant: ['tabular-nums'] }}>
                  {Math.round(score)}
                </T>
                <View style={{ width: 54, height: 4, borderRadius: 2, backgroundColor: c.border }}>
                  <View style={{ width: `${Math.max(0, Math.min(100, score))}%`, height: 4, borderRadius: 2, backgroundColor: color }} />
                </View>
              </View>
              <FollowButton player={p} compact />
            </Row>
          );
        })}
      </View>
      {rows.length > 8 ? <Button title={all ? 'Show top 8' : `Show all ${rows.length}`} size="sm" kind="ghost" onPress={() => setAll((v) => !v)} /> : null}
    </>
  );
}
