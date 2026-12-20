import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { c } from '@/lib/theme';
import { ScanIcon } from './icons';

/** Opens the Card Scanner (Tracker header, beside Trending). Gold so it stands out. */
export function ScannerButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Card Scanner: scan a sports card to find the player"
      onPress={() => router.push('/scanner')}
      hitSlop={6}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: c.gold,
        backgroundColor: c.goldSoft,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <ScanIcon color={c.gold} size={15} />
      <Text style={{ color: c.gold, fontWeight: '800', fontSize: 13 }}>Card Scanner</Text>
    </Pressable>
  );
}
