import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';
import { palette } from '@/lib/theme';
import { T } from './text';

type Variant = 'primary' | 'ghost' | 'danger' | 'link';

export function Button({ title, variant = 'primary', busy, disabled, style, ...rest }: PressableProps & { title: string; variant?: Variant; busy?: boolean }) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={off}
      style={(state) => [styles.base, styles[variant], off && styles.off, state.pressed && { opacity: 0.75 }, typeof style === 'function' ? style(state) : style]}
      {...rest}>
      {busy ? (
        <ActivityIndicator color={variant === 'primary' ? palette.bg : palette.accent} />
      ) : (
        <T style={[styles.text, variant === 'primary' && { color: palette.bg }, variant === 'danger' && { color: palette.loss }, variant === 'link' && { color: palette.accent }]}>
          {title}
        </T>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: palette.accent },
  ghost: { borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surfaceRaised },
  danger: { borderWidth: 1, borderColor: 'rgba(255,92,122,0.5)' },
  link: { paddingVertical: 6, paddingHorizontal: 0 },
  off: { opacity: 0.5 },
  text: { fontWeight: '800', fontSize: 16 },
});
