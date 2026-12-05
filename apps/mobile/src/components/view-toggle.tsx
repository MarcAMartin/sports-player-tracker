import { setPref, useViewMode, VIEW_KEY } from '@/lib/prefs';
import { Seg } from './ui';
import { View } from 'react-native';

/** Compact rows vs full cards (remembered on this phone). */
export function ViewToggle() {
  const mode = useViewMode();
  return (
    <View style={{ width: 168 }}>
      <Seg
        options={[
          { key: 'list', label: 'Compact' },
          { key: 'cards', label: 'Full' },
        ]}
        value={mode}
        onChange={(k) => setPref(VIEW_KEY, k)}
      />
    </View>
  );
}
