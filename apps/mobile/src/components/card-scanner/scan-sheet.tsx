import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { findLeague, type PlayerSummary } from '@player-radar/shared';
import { useAsync, useWatchlist } from '@player-radar/shared/react';
import { api } from '@/lib/api';
import { playerHref } from '@/lib/links';
import { c } from '@/lib/theme';
import { Avatar } from '../avatar';
import { GOLD } from './colors';

export type SheetState = 'open' | 'mini';

/**
 * The player the scanner found, sliding up from the bottom of the camera: who they are, their season
 * at a glance and a big Track button. Swipe down (or tap ⌄) to shrink it to a bar and keep scanning;
 * × closes it.
 */
export function ScanSheet({
  player,
  alternatives,
  state,
  tracked,
  onState,
  onPick,
  onAdded,
  onClose,
}: {
  player: PlayerSummary;
  alternatives: PlayerSummary[];
  state: SheetState;
  tracked: boolean;
  onState: (s: SheetState) => void;
  onPick: (p: PlayerSummary) => void;
  onAdded: (p: PlayerSummary) => void;
  onClose: () => void;
}) {
  'use no memo';
  const insets = useSafeAreaInsets();
  const { toggle } = useWatchlist();
  const detail = useAsync(() => api.player(player), [player.league, player.id]);
  const [y] = useState(() => new Animated.Value(500));
  const [drag] = useState(() => new Animated.Value(0));

  useEffect(() => {
    y.setValue(state === 'open' ? 420 : 120);
    Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 22, stiffness: 220, mass: 0.9 }).start();
  }, [player.id, player.league, state, y]);

  // Swipe the handle: down shrinks (then closes), up opens.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => drag.setValue(Math.max(-40, g.dy)),
        onPanResponderRelease: (_, g) => {
          Animated.spring(drag, { toValue: 0, useNativeDriver: true, damping: 20, stiffness: 260 }).start();
          if (g.dy > 70 || g.vy > 0.8) {
            if (state === 'open') onState('mini');
            else onClose();
          } else if (g.dy < -30 && state === 'mini') onState('open');
        },
      }),
    [state, onState, onClose, drag],
  );

  const track = async () => {
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await toggle(player);
    onAdded(player);
  };

  const meta = [player.team?.name, player.position, player.jersey ? `#${player.jersey}` : undefined, findLeague(player.league)?.short].filter(Boolean).join(' · ');
  const d = detail.data;
  const facts = d ? [d.age ? `Age ${d.age}` : undefined, d.height, d.experience, d.college].filter(Boolean).join(' · ') : '';
  const tiles = (d?.highlights ?? []).slice(0, 4);

  const transform = [{ translateY: Animated.add(y, drag) }];

  if (state === 'mini') {
    return (
      <Animated.View style={[styles.mini, { bottom: Math.max(insets.bottom, 10) + 6, backgroundColor: c.surface, borderColor: c.border, transform }]} {...pan.panHandlers}>
        <Pressable style={styles.miniMain} onPress={() => onState('open')} accessibilityRole="button" accessibilityLabel={`Show ${player.name}`}>
          <Avatar name={player.name} color={player.team?.color} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.miniName, { color: c.text }]} numberOfLines={1}>
              {player.name}
            </Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={1}>
              {meta}
            </Text>
          </View>
        </Pressable>
        {tracked ? (
          <Text style={{ color: c.accent, fontWeight: '800', fontSize: 13 }}>✓ Tracking</Text>
        ) : (
          <Pressable onPress={track} accessibilityRole="button" accessibilityLabel={`Track ${player.name}`} style={({ pressed }) => [styles.miniTrack, { backgroundColor: c.accent }, pressed && { opacity: 0.75 }]}>
            <Text style={{ color: c.onAccent, fontWeight: '800', fontSize: 13 }}>+ Track</Text>
          </Pressable>
        )}
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
          <Text style={{ color: c.textMuted, fontSize: 20, fontWeight: '600' }}>×</Text>
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 14) + 6, backgroundColor: c.surface, borderColor: c.border, transform }]}
      accessibilityViewIsModal
    >
      <View {...pan.panHandlers} style={styles.handleArea}>
        <View style={[styles.handle, { backgroundColor: c.hairline }]} />
        <View style={styles.headerRow}>
          <Avatar name={player.name} color={player.team?.color} size={54} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.foundLabel]}>CARD MATCHED</Text>
            <Text style={[styles.name, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
              {player.name}
            </Text>
            <Text style={{ color: c.textMuted, fontSize: 13 }} numberOfLines={1}>
              {meta}
            </Text>
          </View>
          <View style={{ gap: 10, alignItems: 'center' }}>
            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close" style={[styles.iconBtn, { backgroundColor: c.sunken }]}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '600', marginTop: -2 }}>×</Text>
            </Pressable>
            <Pressable onPress={() => onState('mini')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Minimize" style={[styles.iconBtn, { backgroundColor: c.sunken }]}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '800', marginTop: -3 }}>⌄</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <ScrollView style={{ maxHeight: 250 }} contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
        {detail.loading && !d ? (
          <View style={{ height: 64, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={c.textMuted} />
          </View>
        ) : (
          <>
            {tiles.length > 0 && (
              <View style={{ gap: 6 }}>
                {d?.highlightsTitle ? <Text style={[styles.section, { color: c.textDim }]}>{d.highlightsTitle.toUpperCase()}</Text> : null}
                <View style={styles.tiles}>
                  {tiles.map((t) => (
                    <View key={t.name} style={[styles.tile, { backgroundColor: c.sunken, borderColor: c.border }]}>
                      <Text style={[styles.tileValue, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
                        {t.value}
                      </Text>
                      <Text style={{ color: c.textMuted, fontSize: 11, fontWeight: '700' }} numberOfLines={1}>
                        {t.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
            {facts ? <Text style={{ color: c.textMuted, fontSize: 13 }}>{facts}</Text> : null}
            {d?.injury ? (
              <Text style={{ color: c.warn, fontSize: 13, fontWeight: '700' }} numberOfLines={2}>
                {[d.injury.status, d.injury.type].filter(Boolean).join(': ')}
              </Text>
            ) : null}
          </>
        )}
        {alternatives.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={[styles.section, { color: c.textDim }]}>NOT THEM?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {alternatives.map((p) => (
                <Pressable
                  key={`${p.league}:${p.id}`}
                  onPress={() => onPick(p)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.alt, { borderColor: c.border, backgroundColor: c.tint }, pressed && { opacity: 0.6 }]}
                >
                  <Text style={{ color: c.text, fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>
                    {p.name}
                    <Text style={{ color: c.textMuted, fontWeight: '500' }}> {p.team?.abbreviation ?? findLeague(p.league)?.short}</Text>
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable
          onPress={() => router.push(playerHref(player))}
          accessibilityRole="link"
          style={({ pressed }) => [styles.secondary, { borderColor: c.border, backgroundColor: c.surfaceRaised }, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>Full profile</Text>
        </Pressable>
        {tracked ? (
          <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [styles.primary, { backgroundColor: c.accentSoft, borderColor: c.accent }, pressed && { opacity: 0.75 }]}>
            <Text style={{ color: c.accent, fontWeight: '800', fontSize: 15 }}>✓ Tracking · Scan next</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={track}
            accessibilityRole="button"
            accessibilityLabel={`Track ${player.name}`}
            style={({ pressed }) => [styles.primary, { backgroundColor: c.accent, borderColor: c.accent }, pressed && { opacity: 0.75 }]}
          >
            <Text style={{ color: c.onAccent, fontWeight: '800', fontSize: 15 }}>+ Track player</Text>
          </Pressable>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    gap: 14,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderBottomWidth: 0,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
  },
  handleArea: { paddingTop: 8, gap: 12 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foundLabel: { color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  name: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  iconBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  section: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center', gap: 2 },
  tileValue: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  alt: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, maxWidth: '100%' },
  primary: { flex: 1.4, height: 50, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  secondary: { flex: 1, height: 50, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  mini: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
  },
  miniMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniName: { fontSize: 15.5, fontWeight: '800' },
  miniTrack: { paddingHorizontal: 14, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
