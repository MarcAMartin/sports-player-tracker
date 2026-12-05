import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { initials, teamColor } from '@player-radar/shared';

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

export function TeamLogo({ src, size = 20 }: { src?: string; size?: number }) {
  if (!src) return <View style={{ width: size, height: size }} />;
  return <Image source={{ uri: src }} style={{ width: size, height: size }} contentFit="contain" transition={100} />;
}
