import { HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, containerBackground, font, foregroundStyle, frame, lineLimit, monospacedDigit, padding, shapes, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { LivePlayersState } from '@player-radar/shared';

/**
 * Home screen widget: the tracked players' games today (live first), refreshed by the app.
 * Runs in the widget runtime: no hooks, no outside variables.
 */
function PlayersWidget(props: LivePlayersState, env: WidgetEnvironment) {
  'widget';
  const rows = props.rows ?? [];
  const family = env.widgetFamily ?? 'systemMedium';
  const max = family === 'systemSmall' ? 1 : family === 'systemLarge' ? 6 : 3;
  const accent = '#5B95FF';
  const orange = '#FF6A2A';
  const win = '#34D399';
  const red = '#FF5C7A';
  const muted = '#8B98AE';
  const leadColor = (lead?: string) => (lead === 'up' ? win : lead === 'down' ? red : '#EAF0FA');
  const shown = rows.slice(0, max);
  const updated = props.updated ? new Date(props.updated) : undefined;

  return (
    <VStack alignment="leading" spacing={family === 'systemSmall' ? 4 : 8} modifiers={[
        containerBackground('#0A1222', 'widget'),
        frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }),
        // The small widget is one tap target (WidgetKit ignores Links there): open the player it shows.
        ...(family === 'systemSmall' && shown[0] ? [widgetURL(`statline:/${shown[0].path}`)] : []),
      ]}>
      <HStack>
        <Text modifiers={[font({ size: 12, weight: 'heavy' }), foregroundStyle(orange)]}>StatLine</Text>
        <Spacer />
        {updated ? (
          <Text modifiers={[font({ size: 10 }), foregroundStyle(muted)]}>
            {updated.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
          </Text>
        ) : null}
      </HStack>
      {shown.length === 0 ? (
        <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>
          {rows.length === 0 && !props.updated ? 'Open StatLine to load your players.' : 'None of your players play today.'}
        </Text>
      ) : family === 'systemSmall' ? (
        <VStack alignment="leading" spacing={3}>
          <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle('#EAF0FA'), lineLimit(1)]}>{shown[0].short}</Text>
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(leadColor(shown[0].lead)), monospacedDigit()]}>{shown[0].score}</Text>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(shown[0].state === 'in' ? red : muted)]}>{shown[0].status}</Text>
          {shown[0].big ? (
            <HStack spacing={4} alignment="firstTextBaseline">
              <Text modifiers={[font({ size: 28, weight: 'heavy', design: 'rounded' }), foregroundStyle(accent), monospacedDigit()]}>{shown[0].big.value}</Text>
              <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle(muted)]}>{shown[0].big.label}</Text>
            </HStack>
          ) : null}
          {rows.length > 1 ? <Text modifiers={[font({ size: 10 }), foregroundStyle(muted)]}>{`+${rows.length - 1} more`}</Text> : null}
        </VStack>
      ) : (
        // Medium / large: each row opens its own player's game.
        shown.map((r) => (
          <Link key={r.key} destination={`statline:/${r.path}`}>
          <HStack spacing={8} alignment="center">
            <Text modifiers={[font({ size: 10, weight: 'heavy' }), foregroundStyle('#FFFFFF'), padding({ horizontal: 5, vertical: 3 }), background(r.color, shapes.roundedRectangle({ cornerRadius: 5 })), frame({ minWidth: 36 })]}>
              {r.team}
            </Text>
            <VStack alignment="leading" spacing={1}>
              <HStack spacing={4}>
                <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle('#EAF0FA'), lineLimit(1)]}>{r.short}</Text>
                {r.hurt ? <Text modifiers={[font({ size: 9, weight: 'heavy' }), foregroundStyle(red)]}>{r.hurt.toUpperCase()}</Text> : null}
              </HStack>
              <Text modifiers={[font({ size: 11 }), foregroundStyle(muted), lineLimit(1), monospacedDigit()]}>
                {[r.score, r.status].filter(Boolean).join(' · ')}
              </Text>
              {family === 'systemLarge' && r.line ? (
                <Text modifiers={[font({ size: 11 }), foregroundStyle(muted), lineLimit(1), monospacedDigit()]}>{r.line}</Text>
              ) : null}
            </VStack>
            <Spacer />
            {r.big ? (
              <VStack alignment="trailing" spacing={0}>
                <Text modifiers={[font({ size: 18, weight: 'heavy', design: 'rounded' }), foregroundStyle(accent), monospacedDigit()]}>{r.big.value}</Text>
                <Text modifiers={[font({ size: 8, weight: 'bold' }), foregroundStyle(muted)]}>{r.big.label}</Text>
              </VStack>
            ) : null}
          </HStack>
          </Link>
        ))
      )}
    </VStack>
  );
}

export default createWidget<LivePlayersState>('PlayersWidget', PlayersWidget, { rows: [], updated: 0 });
