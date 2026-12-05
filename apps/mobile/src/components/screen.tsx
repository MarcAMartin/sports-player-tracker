import { useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type ScrollViewInstance, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { c } from '@/lib/theme';
import { H1, T } from './ui';

/**
 * A tab page: big title, optional subtitle and right-side action, pull to refresh.
 * Pages pushed on the stack (game, player) pass `stacked` to skip the safe-area top (the header covers it).
 */
export function Screen({
  title,
  subtitle,
  right,
  children,
  onRefresh,
  stacked = false,
  scrollRef,
  ...rest
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  onRefresh?: () => Promise<unknown> | void;
  stacked?: boolean;
  scrollRef?: React.Ref<ScrollViewInstance>;
} & Omit<ScrollViewProps, 'children' | 'refreshControl'>) {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingTop: stacked ? 12 : insets.top + 10, paddingHorizontal: 14, paddingBottom: 32, gap: 10 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            tintColor={c.accent}
            colors={[c.accent]}
            progressBackgroundColor={c.surface}
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await onRefresh();
              } finally {
                setRefreshing(false);
              }
            }}
          />
        ) : undefined
      }
      {...rest}
    >
      {(title || right) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, gap: 2 }}>
            {typeof title === 'string' ? <H1>{title}</H1> : title}
            {subtitle ? (
              typeof subtitle === 'string' ? (
                <T tone="muted" size="sm">
                  {subtitle}
                </T>
              ) : (
                subtitle
              )
            ) : null}
          </View>
          {right}
        </View>
      )}
      {children}
    </ScrollView>
  );
}
