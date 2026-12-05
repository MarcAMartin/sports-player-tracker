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
        <NativeTabs.Trigger.Label>Timeline</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="list.bullet.below.rectangle" md="view_timeline" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="tracker">
        <NativeTabs.Trigger.Label>Tracker</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="dot.radiowaves.left.and.right" md="radar" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape" md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
