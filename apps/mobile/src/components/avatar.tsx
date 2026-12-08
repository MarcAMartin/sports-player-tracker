import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { darkLogo, initials, teamColor } from '@player-radar/shared';
import { scheme } from '@/lib/theme';

export function Avatar({ name, src, color, size = 44 }: { name: string; src?: string; color?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const ring = teamColor(color);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: ring,
        backgroundColor: `${ring}22`,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {src && !failed ? (
        <Image
          source={{ uri: src }}
          style={{ width: size * 1.15, height: size * 0.85, marginTop: size * 0.15 }}
          contentFit="cover"
          accessibilityLabel={name}
          onError={() => setFailed(true)}
          transition={120}
        />
      ) : (
        <Text style={{ color: '#EAF0FA', fontWeight: '800', fontSize: size * 0.34 }}>{initials(name)}</Text>
      )}
    </View>
  );
}

/** A team logo; in dark mode ESPN's dark-background version, so navy logos (Cowboys, Yankees…) stay visible. */
export function TeamLogo({ src, size = 20 }: { src?: string; size?: number }) {
  const [darkFailed, setDarkFailed] = useState(false);
  if (!src) return <View style={{ width: size, height: size }} />;
  const dark = scheme() === 'dark' && !darkFailed ? darkLogo(src) : undefined;
  return (
    <Image
      source={{ uri: dark ?? src }}
      style={{ width: size, height: size }}
      contentFit="contain"
      transition={100}
      onError={dark ? () => setDarkFailed(true) : undefined}
    />
  );
}
