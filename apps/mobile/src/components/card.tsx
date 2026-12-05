import { StyleSheet, View, type ViewProps } from 'react-native';
import { palette } from '@/lib/theme';
import { T } from './text';

export function Card({ style, title, children, ...rest }: ViewProps & { title?: string }) {
  return (
    <View style={[styles.card, style]} {...rest}>
      {title && <T variant="label">{title}</T>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 12, marginHorizontal: 16 },
});
