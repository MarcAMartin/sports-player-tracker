import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { c } from '@/lib/theme';
import { LogoMark } from './icons';

/** Opens the week's trending players (Tracker header). */
export function TrendingButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Trending players"
      onPress={() => router.push('/trending')}
      hitSlop={6}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <LogoMark color={c.text} size={13} />
      <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>Trending</Text>
    </Pressable>
  );
}
