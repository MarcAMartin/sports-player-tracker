import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { timeAgo, type NewsItem } from '@player-radar/shared';
import { openUrl } from '@/lib/open-url';
import { palette } from '@/lib/theme';
import { T } from './text';

export function NewsRow({ item }: { item: NewsItem }) {
  return (
    <Pressable onPress={() => openUrl(item.url)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      {item.image && <Image source={item.image} style={styles.img} contentFit="cover" transition={150} />}
      <View style={{ flex: 1, gap: 4 }}>
        <T style={{ fontWeight: '700', lineHeight: 20 }} numberOfLines={3}>
          {item.headline}
        </T>
        <T variant="small">{timeAgo(item.published)}</T>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border },
  img: { width: 104, height: 64, borderRadius: 10, backgroundColor: palette.surfaceRaised },
});
