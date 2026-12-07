import { HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, font, foregroundStyle, frame, layoutPriority, lineLimit, monospacedDigit, padding, shapes } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';
import type { LivePlayersState } from '@player-radar/shared';

/**
 * "Your players live": one Live Activity for all tracked players who are playing right now.
 * The server starts, updates and ends it over APNs; the app can also start it while open.
 * Runs in the widget runtime: no hooks, no outside variables (everything lives in this function).
 */
function PlayersLive(props: LivePlayersState, env: LiveActivityEnvironment) {
  'widget';
  const rows = props.rows ?? [];
  const top = rows[0];
  const dim = env.isLuminanceReduced;
  const accent = '#5B95FF';
  const orange = '#FF6A2A';
  const win = '#34D399';
  const red = '#FF5C7A';
  const muted = '#8B98AE';
  const leadColor = (lead?: string) => (lead === 'up' ? win : lead === 'down' ? red : '#EAF0FA');
  // "L. Dončić" -> "Dončić"
  const lastName = (n: string) => n.replace(/^[A-Z][a-z]?\.\s+/, '');

  // Two lines per player (name + score/clock, then the stat line) so three players fit the
  // lock-screen banner's ~160pt height without the top and bottom getting clipped.
  // Each row is its own Link so a tap opens that player's game, not the top one's.
  const row = (r: (typeof rows)[number]) => (
    <Link key={r.key} destination={`statline:/${r.path}`} modifiers={[foregroundStyle({ type: 'hierarchical', style: 'primary' })]}>
    <HStack spacing={10} alignment="center">
      <Text modifiers={[font({ size: 11, weight: 'heavy' }), foregroundStyle('#FFFFFF'), padding({ horizontal: 6, vertical: 3 }), background(r.color, shapes.roundedRectangle({ cornerRadius: 6 })), frame({ minWidth: 40 })]}>
        {r.team}
      </Text>
      <VStack alignment="leading" spacing={1}>
        <HStack spacing={6}>
          <Text modifiers={[font({ size: 14, weight: 'bold' }), lineLimit(1), layoutPriority(1)]}>{r.short}</Text>
          {r.hurt ? <Text modifiers={[font({ size: 10, weight: 'heavy' }), foregroundStyle(red), lineLimit(1)]}>{r.hurt.toUpperCase()}</Text> : null}
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(leadColor(r.lead)), monospacedDigit(), lineLimit(1)]}>{r.score}</Text>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(r.state === 'in' ? red : muted), lineLimit(1)]}>{r.status}</Text>
        </HStack>
        {r.line ? <Text modifiers={[font({ size: 11 }), foregroundStyle(muted), lineLimit(1), monospacedDigit()]}>{r.line}</Text> : null}
      </VStack>
      <Spacer />
      {r.big ? (
        <VStack alignment="trailing" spacing={0}>
          <Text modifiers={[font({ size: 20, weight: 'heavy', design: 'rounded' }), foregroundStyle(dim ? '#EAF0FA' : accent), monospacedDigit()]}>{r.big.value}</Text>
          <Text modifiers={[font({ size: 8, weight: 'bold' }), foregroundStyle(muted)]}>{r.big.label}</Text>
        </VStack>
      ) : null}
    </HStack>
    </Link>
  );

  return {
    banner: (
      <VStack alignment="leading" spacing={7} modifiers={[padding({ horizontal: 16, vertical: 12 })]}>
        <HStack>
          <Text modifiers={[font({ size: 12, weight: 'heavy' }), foregroundStyle(orange)]}>StatLine</Text>
          <Spacer />
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(muted)]}>
            {(rows.some((r) => r.state === 'in') ? 'LIVE' : 'FINAL') + (rows.length > 3 ? ` · +${rows.length - 3} more` : '')}
          </Text>
        </HStack>
        {rows.slice(0, 3).map((r) => row(r))}
      </VStack>
    ),
    // Compact island: who and what the number is ("Dončić" · "14 PTS"), not a bare team code.
    compactLeading: top ? (
      <Text modifiers={[font({ size: 13, weight: 'bold' }), lineLimit(1), frame({ maxWidth: 74, alignment: 'leading' })]}>{lastName(top.short)}</Text>
    ) : (
      <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(orange)]}>SL</Text>
    ),
    compactTrailing: top ? (
      top.big ? (
        <HStack spacing={2} alignment="firstTextBaseline">
          <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(accent), monospacedDigit()]}>{top.big.value}</Text>
          <Text modifiers={[font({ size: 9, weight: 'bold' }), foregroundStyle(muted)]}>{top.big.label}</Text>
        </HStack>
      ) : (
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(muted), lineLimit(1)]}>{top.status}</Text>
      )
    ) : (
      <Text> </Text>
    ),
    minimal: <Text modifiers={[font({ size: 12, weight: 'heavy' }), foregroundStyle(accent), monospacedDigit()]}>{top?.big?.value ?? '•'}</Text>,
    expandedLeading: top ? (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ leading: 4 })]}>
        <Text modifiers={[font({ size: 15, weight: 'bold' }), lineLimit(1)]}>{top.short}</Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(leadColor(top.lead)), monospacedDigit()]}>{top.score}</Text>
      </VStack>
    ) : (
      <Text> </Text>
    ),
    expandedTrailing: top?.big ? (
      <VStack alignment="trailing" spacing={0} modifiers={[padding({ trailing: 4 })]}>
        <Text modifiers={[font({ size: 24, weight: 'heavy', design: 'rounded' }), foregroundStyle(accent), monospacedDigit()]}>{top.big.value}</Text>
        <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle(muted)]}>{top.big.label}</Text>
      </VStack>
    ) : (
      <Text> </Text>
    ),
    expandedBottom: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ horizontal: 4 })]}>
        {top ? (
          <Text modifiers={[font({ size: 12 }), foregroundStyle(muted), lineLimit(1)]}>{[top.status, top.line].filter(Boolean).join(' · ')}</Text>
        ) : null}
        {rows.slice(1, 3).map((r) => row(r))}
      </VStack>
    ),
  };
}

export default createLiveActivity('PlayersLive', PlayersLive);
