import { useState } from 'react';
import { Modal, Pressable, ScrollView, Switch, View } from 'react-native';
import { moveLeague, orderLeagues, SPORT_EMOJI } from '@player-radar/shared';
import { GearIcon } from '@/components/icons';
import { T } from '@/components/ui';
import { HIDDEN_LEAGUES_KEY, LEAGUE_ORDER_KEY, parseHiddenLeagues, setHiddenLeagues, setLeagueOrder, usePref } from '@/lib/prefs';
import { c } from '@/lib/theme';

/** League keys hidden on the Games tab (empty = all shown). */
export function useHiddenLeagues(): string[] {
  return parseHiddenLeagues(usePref<string>(HIDDEN_LEAGUES_KEY, ''));
}

/** The viewer's league order on the Games tab (league keys; empty = the default order). */
export function useLeagueOrder(): string[] {
  return parseHiddenLeagues(usePref<string>(LEAGUE_ORDER_KEY, ''));
}

function MoveButton({ dir, disabled, label, onPress }: { dir: 'up' | 'down'; disabled: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 30,
        height: 30,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? c.sunken : 'transparent',
        opacity: disabled ? 0.25 : 1,
      })}
    >
      <T tone="muted" size="lg" bold>
        {dir === 'up' ? '↑' : '↓'}
      </T>
    </Pressable>
  );
}

/**
 * The cog at the right of the Games title: switch leagues on or off and reorder them for the Games tab
 * (remembered on this device).
 */
export function LeagueSettings() {
  const hidden = useHiddenLeagues();
  const order = useLeagueOrder();
  const customOrder = order.length > 0;
  const leagues = orderLeagues(order);
  const keys = leagues.map((l) => l.key);
  const [open, setOpen] = useState(false);
  const shownCount = leagues.filter((l) => !hidden.includes(l.key)).length;
  const hiddenCount = leagues.length - shownCount;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={hiddenCount ? `League settings, ${hiddenCount} hidden` : 'League settings'}
        style={({ pressed }) => ({
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: hiddenCount ? c.accent : c.border,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <GearIcon color={hiddenCount ? c.accent : c.textMuted} size={20} />
        {hiddenCount > 0 && (
          <View
            style={{
              position: 'absolute',
              top: -4,
              right: -4,
              minWidth: 18,
              height: 18,
              paddingHorizontal: 5,
              borderRadius: 9,
              backgroundColor: c.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T size="xs" bold style={{ color: '#fff' }}>
              {hiddenCount}
            </T>
          </View>
        )}
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 }} onPress={() => setOpen(false)}>
          {/* Taps inside the card don't close it. */}
          <Pressable
            onPress={() => {}}
            style={{ backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border, padding: 16, maxHeight: '80%' }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
              <T size="lg" bold="heavy">
                Leagues
              </T>
              <T tone="muted" size="sm">
                {shownCount} of {leagues.length} shown
              </T>
            </View>
            <T tone="muted" size="sm" style={{ marginBottom: 8 }}>
              Turn off leagues you don&apos;t follow to hide them on the Games tab, and use the arrows to reorder.
            </T>
            <ScrollView style={{ flexGrow: 0 }}>
              {leagues.map((l, i) => {
                const on = !hidden.includes(l.key);
                const last = on && shownCount === 1; // keep at least one league
                return (
                  <View
                    key={l.key}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border }}
                  >
                    <T size="lg">{SPORT_EMOJI[l.sport]}</T>
                    <View style={{ flex: 1 }}>
                      <T bold>{l.short}</T>
                      <T tone="muted" size="xs" numberOfLines={1}>
                        {l.name}
                      </T>
                    </View>
                    <View style={{ flexDirection: 'row' }}>
                      <MoveButton dir="up" disabled={i === 0} label={`Move ${l.name} up`} onPress={() => setLeagueOrder(moveLeague(keys, l.key, -1))} />
                      <MoveButton dir="down" disabled={i === leagues.length - 1} label={`Move ${l.name} down`} onPress={() => setLeagueOrder(moveLeague(keys, l.key, 1))} />
                    </View>
                    <Switch
                      value={on}
                      disabled={last}
                      onValueChange={(v) => setHiddenLeagues(v ? hidden.filter((k) => k !== l.key) : [...hidden, l.key])}
                      trackColor={{ true: c.accent, false: c.sunken }}
                      accessibilityLabel={`Show ${l.name}`}
                    />
                  </View>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
              <Pressable
                onPress={() => {
                  setHiddenLeagues([]);
                  setLeagueOrder([]);
                }}
                disabled={!hiddenCount && !customOrder}
                hitSlop={8}
                accessibilityRole="button"
              >
                <T tone={hiddenCount || customOrder ? 'accent' : 'dim'} bold>
                  Reset
                </T>
              </Pressable>
              <Pressable onPress={() => setOpen(false)} hitSlop={8} accessibilityRole="button">
                <T tone="accent" bold>
                  Done
                </T>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
