import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/lib/theme';
import { T } from './text';

interface Props {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Tab screens have no navigation header, so they pad for the status bar themselves. */
  tab?: boolean;
}

export function Screen({ title, subtitle, right, children, refreshing, onRefresh, tab = true }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ paddingTop: tab ? insets.top + 12 : 12, paddingBottom: 32, gap: 14 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={palette.accent} /> : undefined}>
      {title && (
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <T variant="title">{title}</T>
            {subtitle && <T variant="muted">{subtitle}</T>}
          </View>
          {right}
        </View>
      )}
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 16, gap: 12 },
});
