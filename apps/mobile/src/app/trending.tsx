import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { trendingLeagues, TRENDING_FORMULA, TRENDING_FORMULA_DETAIL, findLeague, type TrendingPlayer } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { useLeagueOrder } from '@/components/league-settings';
import { PlayerRow } from '@/components/player-row';
import { Screen } from '@/components/screen';
import { Chip, Empty, ErrorState, Row, s, Spinner, T } from '@/components/ui';
import { api } from '@/lib/api';
import { c } from '@/lib/theme';

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmt = (ymd: string) => day.format(new Date(`${ymd}T12:00:00Z`));

/** The week's top 25 trending players, all leagues or one. Rows open the player and have the Track button. */
export default function TrendingScreen() {
  const [league, setLeague] = useState<string | undefined>();
  const [how, setHow] = useState(false);
  const order = useLeagueOrder();
  const board = useAsync(() => api.trending(league), [league], { keepPrevious: true });
  const b = board.data;
  const stale = board.loading && !!b && (b.league ?? '') !== (league ?? '');

  return (
    <Screen stacked onRefresh={async () => board.reload()}>
      <T size="sm" tone="muted">
        {[b ? `Top 25 · ${fmt(b.from)} – ${fmt(b.to)}` : "The week's top 25", league ? findLeague(league)?.short : 'All leagues'].join(' · ')}
      </T>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 6 }}>
        <Chip label="All" active={!league} onPress={() => setLeague(undefined)} />
        {trendingLeagues(order).map((l) => (
          <Chip key={l.key} label={l.short} active={league === l.key} onPress={() => setLeague(l.key)} />
        ))}
      </ScrollView>

      <Pressable onPress={() => setHow((v) => !v)} accessibilityRole="button" accessibilityLabel="How we rank">
        <T size="xs" tone="muted" style={{ lineHeight: 16 }}>
          <Text style={{ color: c.text, fontWeight: '700' }}>How we rank: </Text>
          {TRENDING_FORMULA}
          <Text style={{ color: c.accent, fontWeight: '700' }}>{how ? ' Less' : ' More'}</Text>
        </T>
        {how && (
          <T size="xs" tone="muted" style={{ lineHeight: 16, marginTop: 4 }}>
            {TRENDING_FORMULA_DETAIL}
          </T>
        )}
      </Pressable>

      {board.error && !b ? (
        <ErrorState error={board.error} onRetry={board.reload} />
      ) : !b ? (
        <Spinner label="Ranking this week's players" />
      ) : b.players.length === 0 && !stale ? (
        <Empty title="No games in the last 7 days">
          <T tone="muted" size="sm" style={{ textAlign: 'center' }}>
            {findLeague(league ?? '')?.short ?? 'This league'} hasn&apos;t played this week. Pick another league.
          </T>
        </Empty>
      ) : (
        <View style={[s.card, { padding: 4, gap: 0, opacity: stale ? 0.5 : 1 }]}>
          {b.players.map((t, i) => (
            <TrendingRow key={`${t.player.league}:${t.player.id}`} t={t} first={i === 0} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function TrendingRow({ t, first }: { t: TrendingPlayer; first: boolean }) {
  return (
    <PlayerRow
      player={t.player}
      style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.border }}
      lead={
        <T bold tone="muted" style={{ width: 20, textAlign: 'right' }}>
          {t.rank}
        </T>
      }
      detail={
        <T size="xs" tone="muted" numberOfLines={2}>
          {[`${t.games} GP`, ...t.stats.map((x) => `${x.value} ${x.label}`)].join(' · ')}
          {t.news > 0 && <Text style={{ color: c.accent }}>{` · ${t.news} ${t.news === 1 ? 'story' : 'stories'}`}</Text>}
        </T>
      }
      stat={
        <Row style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999, backgroundColor: c.accentSoft }}>
          <T bold="heavy" tone="accent" size="sm">
            {Math.round(t.score)}
          </T>
        </Row>
      }
    />
  );
}
