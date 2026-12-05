import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { initials, teamColor } from '@player-radar/shared';

export function Avatar({ name, src, color, size = 56 }: { name: string; src?: string; color?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const ring = teamColor(color);
  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius: size / 2, borderColor: ring, backgroundColor: `${ring}22` }]}>
      {src && !failed ? (
        <Image source={src} style={styles.img} contentFit="cover" contentPosition="top" transition={150} onError={() => setFailed(true)} />
      ) : (
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.34 }}>{initials(name)}</Text>
      )}
    </View>
  );
}

export function TeamLogo({ src, size = 20 }: { src?: string; size?: number }) {
  if (!src) return null;
  return <Image source={src} style={{ width: size, height: size }} contentFit="contain" />;
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  img: { width: '100%', height: '100%' },
});
