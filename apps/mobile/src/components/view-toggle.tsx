import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { setPref, useViewMode, VIEW_KEY, type ViewMode } from '@/lib/prefs';
import { c } from '@/lib/theme';
import { s } from './ui';

/** One horizontal line for Compact, three for Full. */
function LinesIcon({ count, color }: { count: 1 | 3; color: string }) {
  const ys = count === 1 ? [12] : [6, 12, 18];
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round">
      <Path d={ys.map((y) => `M5 ${y}h14`).join('')} />
    </Svg>
  );
}

/** Compact rows vs full cards (remembered on this phone), as icons: one line vs three. */
export function ViewToggle() {
  const mode = useViewMode();
  const options: { key: ViewMode; label: string; count: 1 | 3 }[] = [
    { key: 'list', label: 'Compact', count: 1 },
    { key: 'cards', label: 'Full', count: 3 },
  ];
  return (
    <View style={[s.seg, { width: 96 }]} accessibilityRole="tablist" accessibilityLabel="Layout">
      {options.map((o) => {
        const on = mode === o.key;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            hitSlop={4}
            onPress={() => setPref(VIEW_KEY, o.key)}
            style={[s.segBtn, { paddingHorizontal: 0, paddingVertical: 5 }, on && s.segBtnActive]}
          >
            <LinesIcon count={o.count} color={on ? c.text : c.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}
