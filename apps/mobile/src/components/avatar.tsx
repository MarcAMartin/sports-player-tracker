import { Text, View } from 'react-native';
import { initials, teamColor } from '@player-radar/shared';

/** A player's initials in a ring of their team colour. No photos: the app shows no player images (`src` is ignored). */
export function Avatar({ name, color, size = 44 }: { name: string; src?: string; color?: string; size?: number }) {
  const ring = teamColor(color);
  return (
    <View
      accessibilityLabel={name}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: ring,
        backgroundColor: `${ring}22`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#EAF0FA', fontWeight: '800', fontSize: size * 0.34 }}>{initials(name)}</Text>
    </View>
  );
}

/** Team logos are no longer shown (text only, no branded images); the team's name or abbreviation sits beside it. */
export function TeamLogo(_props: { src?: string; size?: number }) {
  return null;
}
