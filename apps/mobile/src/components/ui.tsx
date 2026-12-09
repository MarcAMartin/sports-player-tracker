import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { c, font, themed } from '@/lib/theme';
import { LogoLoader } from './logo-loader';

const LOADER_SIZE = 84;
import { PageSkeleton, type SkeletonShape } from './page-skeleton';

type Tone = 'default' | 'muted' | 'dim' | 'accent' | 'blue' | 'win' | 'loss' | 'warn';
const toneColor: Record<Tone, string> = themed(() => ({
  default: c.text,
  muted: c.textMuted,
  dim: c.textDim,
  accent: c.accent,
  blue: c.accent,
  win: c.win,
  loss: c.loss,
  warn: c.warn,
}));

export function T({
  tone = 'default',
  size = 'md',
  bold,
  style,
  ...rest
}: TextProps & { tone?: Tone; size?: keyof typeof font; bold?: boolean | 'heavy' }) {
  return (
    <Text
      {...rest}
      style={[
        { color: toneColor[tone], fontSize: font[size], fontWeight: bold === 'heavy' ? '800' : bold ? '700' : '400', fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}

export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[{ color: c.text, fontSize: font.xxl, fontWeight: '800', letterSpacing: -0.5 }, style]} numberOfLines={1} adjustsFontSizeToFit>
      {children}
    </Text>
  );
}

export function SectionTitle({ children, live }: { children: ReactNode; live?: boolean }) {
  return (
    <View style={s.sectionTitle}>
      {live && <LiveDot />}
      <Text style={[s.sectionText, live && { color: c.loss }]}>{children}</Text>
    </View>
  );
}

export function Card({ children, style, accent }: { children: ReactNode; style?: StyleProp<ViewStyle>; accent?: string }) {
  return <View style={[s.card, accent ? { borderTopColor: accent, borderTopWidth: 3 } : null, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  kind = 'default',
  size = 'md',
  disabled,
  busy,
  style,
}: {
  title: string;
  onPress?: PressableProps['onPress'];
  kind?: 'default' | 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = kind === 'primary' ? c.accent : kind === 'danger' ? 'rgba(255,92,122,0.12)' : kind === 'ghost' ? 'transparent' : c.surfaceRaised;
  const fg = kind === 'primary' ? c.onAccent : kind === 'danger' ? c.loss : c.text;
  const border = kind === 'primary' ? c.accent : kind === 'danger' ? 'rgba(255,92,122,0.45)' : c.border;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        s.btn,
        size === 'sm' && s.btnSm,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : <Text style={{ color: fg, fontWeight: '700', fontSize: size === 'sm' ? font.sm : font.md }}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({
  label,
  icon,
  active,
  onPress,
  count,
  dim,
  disabled,
}: {
  label: string;
  icon?: string;
  active?: boolean;
  onPress?: () => void;
  count?: number;
  dim?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[s.chip, active && s.chipActive, (dim || disabled) && !active && { opacity: disabled ? 0.35 : 0.6 }]}
    >
      {icon ? <Text style={{ fontSize: 14 }}>{icon}</Text> : null}
      <Text style={[s.chipText, active && { color: c.onAccent }]} numberOfLines={1}>
        {label}
      </Text>
      {count != null && count > 0 && <Text style={[s.chipCount, active && { color: c.onAccent }]}>{count}</Text>}
    </Pressable>
  );
}

/** Segmented control (two or three options). */
export function Seg<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={s.seg} accessibilityRole="tablist">
      {options.map((o) => (
        <Pressable
          key={o.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === o.key }}
          onPress={() => onChange(o.key)}
          style={[s.segBtn, value === o.key && s.segBtnActive]}
        >
          <Text style={[s.segText, value === o.key && { color: c.text }]} numberOfLines={1}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function LiveDot({ size = 8 }: { size?: number }) {
  const v = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.35, duration: 800, useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.loss, opacity: v }} />;
}

export function LiveBadge() {
  return (
    <View style={s.liveBadge}>
      <Text style={s.liveBadgeText}>LIVE</Text>
    </View>
  );
}

/** A page loading: the logo animation with skeleton cards under it. `label` is read out by VoiceOver. */
export function Spinner({ label = 'Loading', shape = 'list', inScreen = false }: { label?: string; shape?: SkeletonShape; inScreen?: boolean }) {
  // Inside a tab's scrolling Screen the area is only as tall as its content, so the logo measures where it sits on
  // the phone and pads itself to the middle (and the Screen already gives the side padding).
  if (inScreen)
    return (
      <View style={{ minHeight: '100%' }} accessibilityRole="progressbar" accessibilityLabel={label}>
        <PageSkeleton shape={shape} />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <LogoLoader size={LOADER_SIZE} />
        </View>
      </View>
    );
  // The loading area runs from under the header to the bottom of the screen, so its height says where the
  // screen's middle is inside it (measuring the position on screen can come back 0 on the first layout).
  const { height: screen } = useWindowDimensions();
  const [area, setArea] = useState<number | null>(null);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: 14, paddingTop: 12 }} accessibilityRole="progressbar" accessibilityLabel={label}>
      <PageSkeleton shape={shape} />
      {/* The logo sits centred on the phone's screen (not just the area under the header), over the faint skeleton cards. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setArea(e.nativeEvent.layout.height)}>
        {area != null && (
          <View style={{ paddingTop: Math.max(24, area - screen / 2 - LOADER_SIZE / 2 - 12) }}>
            <LogoLoader inline size={LOADER_SIZE} />
          </View>
        )}
      </View>
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: Error | string; onRetry?: () => void }) {
  const message = typeof error === 'string' ? error : error.message;
  const offline = message.includes('reach the StatLine server');
  return (
    <View style={s.state}>
      <T bold>{offline ? 'StatLine is unavailable' : 'Something went wrong'}</T>
      <T tone="muted" size="sm" style={{ textAlign: 'center' }}>
        {offline ? "We couldn't load this right now. Check your connection and try again." : message}
      </T>
      {onRetry && <Button title="Try again" onPress={onRetry} size="sm" />}
    </View>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={s.state}>
      <T bold>{title}</T>
      {children}
    </View>
  );
}

/** Placeholder cards; `faint` makes them light grey and see-through (under the page loader). */
export function Skeleton({ count = 3, height = 76, faint = false }: { count?: number; height?: number; faint?: boolean }) {
  const v = useState(() => new Animated.Value(0.5))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ gap: 10 }}>
      {Array.from({ length: count }, (_, i) => (
        <Animated.View
          key={i}
          style={[s.card, { height, opacity: v }, faint && { backgroundColor: 'rgba(203, 213, 225, 0.10)', borderWidth: 0, shadowOpacity: 0 }]}
        />
      ))}
    </View>
  );
}

export function Row({ children, style, gap = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

/** "12 PTS" style stat: bold value, small label. */
export function Stat({ value, label, tone }: { value: string | number; label: string; tone?: Tone }) {
  return (
    <Text style={{ color: tone ? toneColor[tone] : c.text, fontSize: font.sm, fontVariant: ['tabular-nums'] }}>
      <Text style={{ fontWeight: '800' }}>{value}</Text> <Text style={{ color: c.textMuted, fontSize: font.xs }}>{label}</Text>
    </Text>
  );
}

export const s = themed(() => StyleSheet.create({
  card: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 2 },
  sectionText: { color: c.textMuted, fontSize: font.sm, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  btn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnSm: { minHeight: 34, paddingHorizontal: 12, borderRadius: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 999,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  chipActive: { backgroundColor: c.accent, borderColor: c.accent },
  chipText: { color: c.text, fontWeight: '700', fontSize: font.sm },
  chipCount: { color: c.textMuted, fontWeight: '700', fontSize: font.xs },
  seg: { flexDirection: 'row', backgroundColor: c.sunken, borderRadius: 10, padding: 3, borderWidth: 1, borderColor: c.border },
  segBtn: { flex: 1, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, alignItems: 'center' },
  segBtnActive: { backgroundColor: c.segActive },
  segText: { color: c.textMuted, fontWeight: '700', fontSize: font.sm },
  liveBadge: { backgroundColor: c.loss, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  liveBadgeText: { color: '#fff', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  state: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 36, paddingHorizontal: 16 },
}));
