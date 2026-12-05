import { NativeTabs } from 'expo-router/native-tabs';
import { palette } from '@/lib/theme';

/** Native tab bar (UITabBar on iOS, Material bottom navigation on Android). */
export default function AppTabs() {
  return (
    <NativeTabs
      backgroundColor={palette.bg}
      indicatorColor={palette.accentSoft}
      iconColor={{ default: palette.textMuted, selected: palette.accent }}
      labelStyle={{ default: { color: palette.textMuted }, selected: { color: palette.accent } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Radar</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="dot.radiowaves.left.and.right" md="radar" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search">
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="browse">
        <NativeTabs.Trigger.Label>Browse</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sportscourt" md="sports" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="news">
        <NativeTabs.Trigger.Label>News</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="newspaper" md="newspaper" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
