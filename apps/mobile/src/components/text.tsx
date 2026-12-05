import { StyleSheet, Text, type TextProps } from 'react-native';
import { palette } from '@/lib/theme';

type Variant = 'title' | 'heading' | 'body' | 'muted' | 'label' | 'small';

export function T({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <Text style={[styles.base, styles[variant], style]} {...rest} />;
}

const styles = StyleSheet.create({
  base: { color: palette.text, fontSize: 15 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8 },
  heading: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  body: {},
  muted: { color: palette.textMuted, fontSize: 14 },
  label: { color: palette.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  small: { color: palette.textMuted, fontSize: 12 },
});
