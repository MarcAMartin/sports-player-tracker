import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { palette } from '@/lib/theme';

export interface ChipOption {
  key: string;
  label: string;
}

export function Chips({ options, value, onChange }: { options: ChipOption[]; value: string; onChange: (key: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} style={[styles.chip, active && styles.active]}>
            <Text style={[styles.text, active && styles.textActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingHorizontal: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface },
  active: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  text: { color: palette.textMuted, fontWeight: '700', fontSize: 13 },
  textActive: { color: palette.accent },
});
