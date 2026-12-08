import { useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { leagueLabel, playerKey, type PlayerSummary } from '@player-radar/shared';
import { setPref, usePref } from '@/lib/prefs';
import { c } from '@/lib/theme';
import { Avatar } from './avatar';
import { FilterIcon, SearchIcon } from './icons';
import { Chip, Row, s, Seg, T } from './ui';

export type PlayerSort = 'added' | 'name' | 'league';
export interface PlayerFilter {
  query: string;
  leagues: string[];
  /** Picked players (playerKey); empty means everyone. */
  players: string[];
  sort: PlayerSort;
}

/** Which screen's filter: each is remembered on its own. */
export type FilterScreen = 'tracker' | 'watch';
const EMPTY: PlayerFilter = { query: '', leagues: [], players: [], sort: 'added' };

/** A screen's player filter (search, leagues, picked players, sort), remembered on this phone. */
export function usePlayerFilter(screen: FilterScreen) {
  const key = `statline.filter.${screen}`;
  const raw = usePref(key, '');
  let filter = EMPTY;
  try {
    if (raw) filter = { ...EMPTY, ...JSON.parse(raw) };
  } catch {}
  const update = (patch: Partial<PlayerFilter>) => setPref(key, JSON.stringify({ ...filter, ...patch }));
  const clear = () => setPref(key, JSON.stringify({ ...EMPTY, sort: filter.sort }));
  return { filter, update, clear };
}

export function matchesPlayerFilter(f: PlayerFilter, p: PlayerSummary): boolean {
  if (f.leagues.length && !f.leagues.includes(p.league)) return false;
  if (f.players.length && !f.players.includes(playerKey(p))) return false;
  const q = f.query.trim().toLowerCase();
  if (!q) return true;
  const hay = [p.name, p.team?.name, p.team?.abbreviation, p.position, leagueLabel(p.league)].filter(Boolean).join(' ').toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

export function sortPlayers<T extends { player: PlayerSummary }>(rows: T[], sort: PlayerSort): T[] {
  if (sort === 'name') return [...rows].sort((a, b) => a.player.name.localeCompare(b.player.name));
  if (sort === 'league') return [...rows].sort((a, b) => leagueLabel(a.player.league).localeCompare(leagueLabel(b.player.league)) || a.player.name.localeCompare(b.player.name));
  return rows;
}

/**
 * A Filter button that opens a panel (search by name / team / position, leagues, pick players,
 * sort) and closes again; open or closed and the choices are remembered per screen.
 */
export function PlayerFilterBar({
  screen,
  players,
  filter,
  update,
  clear,
  shown,
  sort = true,
  beside,
}: {
  screen: FilterScreen;
  players: PlayerSummary[];
  filter: PlayerFilter;
  update: (patch: Partial<PlayerFilter>) => void;
  clear: () => void;
  shown: number;
  /** Offer the sort control (Player Watch keeps its own live-first order). */
  sort?: boolean;
  /** Shown right after the Filter button (the Tracker's Compact/Full toggle). */
  beside?: ReactNode;
}) {
  const openKey = `statline.filter.${screen}.open`;
  const open = usePref(openKey, 'closed', ['open', 'closed']) === 'open';
  const leagues = [...new Set(players.map((p) => p.league))];
  const count = (filter.query.trim() ? 1 : 0) + (filter.leagues.length ? 1 : 0) + (filter.players.length ? 1 : 0);
  const [allChips, setAllChips] = useState(false);
  // Big lists (100 players) stay small: picked players first, the search box narrows the chips too,
  // and only a dozen show until "Show all".
  const q = filter.query.trim().toLowerCase();
  const pickable = players
    .filter((p) => !filter.leagues.length || filter.leagues.includes(p.league))
    .filter((p) => filter.players.includes(playerKey(p)) || !q || matchesPlayerFilter({ ...filter, leagues: [], players: [] }, p))
    .sort((a, b) => Number(filter.players.includes(playerKey(b))) - Number(filter.players.includes(playerKey(a))));
  const CHIP_CAP = 12;
  const chips = allChips ? pickable : pickable.slice(0, Math.max(CHIP_CAP, filter.players.length));
  const togglePlayer = (k: string) => update({ players: filter.players.includes(k) ? filter.players.filter((x) => x !== k) : [...filter.players, k] });
  const active = count > 0;
  if (players.length < 2) return null;
  const toggleLeague = (l: string) => {
    const next = filter.leagues.includes(l) ? filter.leagues.filter((x) => x !== l) : [...filter.leagues, l];
    // Drop picked players the league filter now hides, so the two never contradict.
    update({ leagues: next, players: next.length ? filter.players.filter((k) => next.includes(k.split(':')[0])) : filter.players });
  };

  return (
    <View style={{ gap: 10 }}>
      <Row gap={10}>
        <Pressable
          onPress={() => setPref(openKey, open ? 'closed' : 'open')}
          accessibilityRole="button"
          accessibilityLabel="Filter tracked players"
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => [
            { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, borderWidth: 1, borderColor: active || open ? c.accent : c.border, backgroundColor: active ? c.accentSoft : c.surface },
            pressed && { opacity: 0.7 },
          ]}
        >
          <FilterIcon color={active || open ? c.accent : c.textMuted} />
          <T size="sm" bold tone={active || open ? 'accent' : 'muted'}>
            Filter
          </T>
          {active ? (
            <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
              <T size="xs" bold style={{ color: c.onAccent }}>
                {count}
              </T>
            </View>
          ) : null}
          <T size="sm" bold tone="muted" style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
            ›
          </T>
        </Pressable>
        {beside}
        <View style={{ flex: 1 }} />
        {active ? (
          <>
            <T size="xs" tone="muted">
              {`${shown} of ${players.length}`}
            </T>
            <Pressable onPress={clear} hitSlop={8} accessibilityRole="button">
              <T size="sm" bold tone="accent">
                Clear
              </T>
            </Pressable>
          </>
        ) : sort && filter.sort !== 'added' ? (
          <T size="xs" tone="muted">
            {filter.sort === 'name' ? 'Name A–Z' : 'By league'}
          </T>
        ) : null}
      </Row>

      {open ? (
        <View style={[s.card, { gap: 12 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.surfaceRaised, borderRadius: 10, borderWidth: 1, borderColor: c.border, paddingHorizontal: 10 }}>
            <SearchIcon color={c.textMuted} size={16} />
            <TextInput
              value={filter.query}
              onChangeText={(query) => update({ query })}
              placeholder="Name, team or position"
              placeholderTextColor={c.textDim}
              autoCorrect={false}
              autoComplete="off"
              textContentType="none"
              returnKeyType="done"
              clearButtonMode="while-editing"
              style={{ flex: 1, color: c.text, fontSize: 15, letterSpacing: 0, height: 40 }}
              accessibilityLabel="Filter your tracked players"
            />
          </View>
          {leagues.length > 1 ? (
            <View style={{ gap: 6 }}>
              <T size="xs" bold tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
                Leagues
              </T>
              <Row gap={6} style={{ flexWrap: 'wrap' }}>
                <Chip label="All" active={!filter.leagues.length} onPress={() => update({ leagues: [] })} />
                {leagues.map((l) => (
                  <Chip key={l} label={leagueLabel(l)} count={players.filter((p) => p.league === l).length} active={filter.leagues.includes(l)} onPress={() => toggleLeague(l)} />
                ))}
              </Row>
            </View>
          ) : null}
          <View style={{ gap: 6 }}>
            <Row>
              <T size="xs" bold tone="muted" style={{ flex: 1, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                Players
              </T>
              {filter.players.length ? (
                <Pressable onPress={() => update({ players: [] })} hitSlop={8}>
                  <T size="xs" bold tone="accent">
                    Show all
                  </T>
                </Pressable>
              ) : null}
            </Row>
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              {chips.map((p) => {
                const k = playerKey(p);
                const on = filter.players.includes(k);
                return (
                  <Pressable
                    key={k}
                    onPress={() => togglePlayer(k)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={({ pressed }) => [
                      { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 3, paddingRight: 10, paddingVertical: 3, borderRadius: 99, borderWidth: 1, borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentSoft : c.surfaceRaised },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Avatar name={p.name} src={p.headshot} color={p.team?.color} size={24} />
                    <T size="sm" bold={on} tone={on ? 'accent' : 'default'} numberOfLines={1}>
                      {p.shortName ?? p.name}
                    </T>
                  </Pressable>
                );
              })}
            </Row>
            {pickable.length > CHIP_CAP ? (
              <Pressable onPress={() => setAllChips((v) => !v)} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
                <T size="sm" bold tone="accent">
                  {allChips ? 'Show fewer' : `Show all ${pickable.length}`}
                </T>
              </Pressable>
            ) : null}
            {q && !pickable.length ? (
              <T size="sm" tone="muted">
                No players match “{filter.query.trim()}”
              </T>
            ) : null}
          </View>
          {sort ? (
          <View style={{ gap: 6 }}>
            <T size="xs" bold tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
              Sort
            </T>
            <Seg
              options={[
                { key: 'added', label: 'Recently added' },
                { key: 'name', label: 'Name' },
                { key: 'league', label: 'League' },
              ]}
              value={filter.sort}
              onChange={(v) => update({ sort: v })}
            />
          </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Split a list by league when the filter calls for it (2+ leagues picked, or sorted by league). */
export function shouldGroupByLeague(f: PlayerFilter, sortable = true): boolean {
  return f.leagues.length > 1 || (sortable && f.sort === 'league');
}

/**
 * The list, with a league header ("NBA", "NFL") over each league's part when `group` is on and
 * more than one league is present. Leagues keep the order they were picked in, then A–Z.
 */
export function LeagueGroups<T>({
  items,
  league,
  group,
  order = [],
  render,
}: {
  items: T[];
  league: (item: T) => string;
  group: boolean;
  order?: string[];
  render: (item: T) => React.ReactNode;
}) {
  const leagues = [...new Set(items.map(league))];
  if (!group || leagues.length < 2) return <>{items.map(render)}</>;
  const rank = (l: string) => (order.includes(l) ? order.indexOf(l) : order.length);
  leagues.sort((a, b) => rank(a) - rank(b) || leagueLabel(a).localeCompare(leagueLabel(b)));
  return (
    <>
      {leagues.map((l) => {
        const part = items.filter((x) => league(x) === l);
        return (
          <View key={l} style={{ gap: 8 }}>
            <Row gap={8} style={{ marginTop: 4 }}>
              <T size="sm" bold tone="accent" style={{ letterSpacing: 0.4 }}>
                {leagueLabel(l)}
              </T>
              <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
              <T size="xs" tone="dim">
                {part.length}
              </T>
            </Row>
            {part.map(render)}
          </View>
        );
      })}
    </>
  );
}
