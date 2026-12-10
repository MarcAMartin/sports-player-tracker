import { Alert, Linking, Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { findLeague, type TeamRef } from '@player-radar/shared';
import { isFollowedTeam, toggleFollowedTeam, useFollowedTeams } from '@/lib/followed-teams';
import { askPermission, useNotificationPrefs, usePermission } from '@/lib/notifications';
import { c } from '@/lib/theme';
import { T } from './ui';

function Bell({ on, color }: { on: boolean; color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill={on ? color : 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </Svg>
  );
}

/** Follow a team: a push alert when each of its games starts (sent with this phone's push registration). */
export function TeamBell({ league, team }: { league: string; team: TeamRef }) {
  const on = isFollowedTeam(useFollowedTeams(), league, team.id);
  const [permission, setPermission] = usePermission();
  const prefs = useNotificationPrefs();
  const color = on ? c.accent : c.textMuted;

  const toggle = async () => {
    const sport = findLeague(league)?.sport;
    if (!sport) return;
    const now = toggleFollowedTeam({ league, sport, id: team.id, name: team.name, abbreviation: team.abbreviation, logo: team.logo, color: team.color });
    if (!now) return;
    if (permission === 'undetermined') setPermission(await askPermission());
    else if (permission === 'denied') {
      Alert.alert('Notifications are off', `Turn on notifications for StatLine in Settings to get an alert when ${team.abbreviation ?? team.name} games start.`, [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => void Linking.openSettings() },
      ]);
    } else if (!prefs.gameStart) {
      Alert.alert('Game-start alerts are off', 'Turn on "Game about to start" in Settings → Notifications to get these alerts.');
    }
  };

  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? `Following ${team.name}: tap to stop game-start alerts` : `Follow ${team.name}: alert when each game starts`}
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
        alignSelf: 'flex-start',
      })}
    >
      <Bell on={on} color={color} />
      <T size="sm" bold style={{ color }}>
        {on ? 'Following' : 'Follow'}
      </T>
    </Pressable>
  );
}
