import { Alert, Linking, Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { isFollowedGame, type BoxScore } from '@player-radar/shared';
import { toggleFollowedGame, useFollowedGames } from '@/lib/followed-games';
import { askPermission, useNotificationPrefs, usePermission } from '@/lib/notifications';
import { c } from '@/lib/theme';
import { Row, T } from './ui';

function Bell({ on, color }: { on: boolean; color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill={on ? color : 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </Svg>
  );
}

/** Follow one game from its match preview: a push alert when it starts (sent with this phone's push registration). */
export function GameBell({ g }: { g: BoxScore }) {
  const on = isFollowedGame(useFollowedGames(), g.league, g.eventId);
  const [permission, setPermission] = usePermission();
  const prefs = useNotificationPrefs();
  const color = on ? c.accent : c.textMuted;
  const name = g.teams.map((t) => t.team.abbreviation ?? t.team.name).join(' @ ');

  const toggle = async () => {
    const now = toggleFollowedGame({ league: g.league, sport: g.sport, eventId: g.eventId, name, date: g.date });
    if (!now) return;
    if (permission === 'undetermined') setPermission(await askPermission());
    else if (permission === 'denied') {
      Alert.alert('Notifications are off', `Turn on notifications for StatLine in Settings to get an alert when ${name} starts.`, [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => void Linking.openSettings() },
      ]);
    } else if (!prefs.gameStart) {
      Alert.alert('Game-start alerts are off', 'Turn on "Game about to start" in Settings → Notifications to get these alerts.');
    }
  };

  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
      <T size="sm" tone="muted" style={{ flex: 1 }}>
        {on ? "We'll tell you when this game starts" : 'Get an alert when this game starts'}
      </T>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={on ? `Alert on for ${name}: tap to turn it off` : `Alert me when ${name} starts`}
        hitSlop={6}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 11,
          paddingVertical: 7,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: on ? c.accent : c.border,
          backgroundColor: on ? c.accentSoft : c.surface,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Bell on={on} color={color} />
        <T size="sm" bold style={{ color }}>
          {on ? 'Alert on' : 'Alert me'}
        </T>
      </Pressable>
    </Row>
  );
}
