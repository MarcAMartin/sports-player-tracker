import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { palette } from '@/lib/theme';
import { T } from './text';

export type TextInputRef = ComponentRef<typeof TextInput>;

export function Field({ label, hint, style, ref, ...rest }: TextInputProps & { label: string; hint?: string; ref?: Ref<TextInputRef> }) {
  return (
    <View style={{ gap: 6 }}>
      <T variant="label" style={{ fontSize: 11 }}>
        {label}
      </T>
      <TextInput ref={ref} placeholderTextColor={palette.textDim} style={[styles.input, style]} {...rest} />
      {hint && <T variant="small">{hint}</T>}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: palette.bg,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: palette.text,
    fontSize: 16,
  },
});
