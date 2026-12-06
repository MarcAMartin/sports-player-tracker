import { Text, View } from 'react-native';
import { bettingLine, type GameCompetitor, type GameOdds } from '@player-radar/shared';
import { c } from '@/lib/theme';

/** Game total, over/under, spread and moneyline chips (sportsbook lines via ESPN). */
export function BetLine({
  game,
  showProvider = false,
  small = false,
  center = false,
}: {
  game: { state: 'pre' | 'in' | 'post'; competitors: GameCompetitor[]; odds?: GameOdds };
  showProvider?: boolean;
  small?: boolean;
  /** Centre the chips (the game page's scoreboard). */
  center?: boolean;
}) {
  const chips = bettingLine(game);
  if (!chips.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: center ? 'center' : 'flex-start' }} accessibilityLabel="Betting lines">
      {chips.map((ch) => {
        const color = ch.tone === 'over' ? c.win : ch.tone === 'under' ? c.accent2 : ch.tone === 'push' ? c.warn : c.text;
        return (
          <View
            key={ch.label}
            style={{
              flexDirection: 'row',
              gap: 4,
              paddingHorizontal: small ? 6 : 8,
              paddingVertical: small ? 2 : 3,
              borderRadius: 7,
              backgroundColor: c.surfaceRaised,
              borderWidth: 1,
              borderColor: ch.tone === 'over' ? 'rgba(52,211,153,0.5)' : ch.tone === 'under' ? 'rgba(255,106,42,0.55)' : c.border,
            }}
          >
            <Text style={{ color: c.textMuted, fontSize: small ? 10.5 : 11.5, fontWeight: '700' }}>{ch.label}</Text>
            <Text style={{ color, fontSize: small ? 10.5 : 11.5, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{ch.value}</Text>
          </View>
        );
      })}
      {showProvider && game.odds?.provider && <Text style={{ color: c.textDim, fontSize: 11, alignSelf: 'center' }}>Lines: {game.odds.provider}</Text>}
    </View>
  );
}
