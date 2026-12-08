import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { fieldPosition, isPlayerScore, matchupColors, periodName, type BoxScore, type GamePlay, type PlayerSummary, type ScoringPlay } from '@player-radar/shared';
import { setPref, usePref } from '@/lib/prefs';
import { c } from '@/lib/theme';
import { TeamLogo } from './avatar';
import { Button, LiveDot, Row, s, Seg, SectionTitle, T } from './ui';

/**
 * A card that folds down to its title. Closed until opened; whether it's open is remembered
 * (per section, across games).
 */
export function Collapsible({ id, title, head, note, children }: { id: string; title: string; head?: React.ReactNode; note?: string; children: React.ReactNode }) {
  const key = `statline.game.${id}`;
  const open = usePref(key, 'closed', ['open', 'closed']) === 'open';
  return (
    <View style={s.card}>
      <Pressable
        onPress={() => setPref(key, open ? 'closed' : 'open')}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 8 }, pressed && { opacity: 0.6 }]}
      >
        {head ? (
          <View style={{ flex: 1 }} accessibilityLabel={title}>
            {head}
          </View>
        ) : (
          <T bold size="lg" style={{ flex: 1 }}>
            {title}
          </T>
        )}
        {note ? (
          <T size="sm" tone="muted">
            {note}
          </T>
        ) : null}
        <T bold tone="muted" style={{ fontSize: 18, width: 16, textAlign: 'center', transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          ›
        </T>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

/** Live football: down & distance, a field with the ball and the line to gain, and the last play. */
export function FieldSituation({ g }: { g: BoxScore }) {
  const sit = g.situation;
  if (!sit) return null;
  const [away, home] = g.teams;
  const offense = g.teams.find((t) => t.team.id === sit.possession);
  const pos = fieldPosition(g);
  return (
    <View style={[s.card, sit.isRedZone && { borderColor: 'rgba(255,92,122,0.5)' }]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={6} style={{ flexShrink: 1 }}>
          <LiveDot />
          <T bold size="lg">
            On the field
          </T>
        </Row>
        {sit.isRedZone ? (
          <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: 'rgba(255,92,122,0.16)' }}>
            <T size="xs" bold tone="loss">
              RED ZONE
            </T>
          </View>
        ) : null}
      </Row>
      <Row gap={8}>
        {offense ? <TeamLogo src={offense.team.logo} size={26} /> : null}
        <View style={{ flex: 1 }}>
          <T bold>{sit.downDistanceText ?? (offense ? `${offense.team.abbreviation} ball${sit.possessionText ? ` at ${sit.possessionText}` : ''}` : sit.possessionText ?? 'Between plays')}</T>
          {sit.drive ? (
            <T size="xs" tone="muted">
              Drive: {sit.drive}
            </T>
          ) : null}
        </View>
      </Row>
      {away && home ? (
        <Field
          awayColor={matchupColors(away.team, home.team).away}
          homeColor={matchupColors(away.team, home.team).home}
          awayLabel={away.team.abbreviation ?? ''}
          homeLabel={home.team.abbreviation ?? ''}
          ball={pos?.ball}
          lineToGain={pos?.lineToGain}
          offense={pos?.offense}
        />
      ) : null}
      {sit.lastPlay ? (
        <View style={{ gap: 2 }}>
          <T size="xs" tone="dim" bold>
            LAST PLAY
          </T>
          <T size="sm" tone="muted">
            {sit.lastPlay}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** A 100-yard field: away end zone on the left, home on the right. */
function Field({
  awayColor,
  homeColor,
  awayLabel,
  homeLabel,
  ball,
  lineToGain,
  offense,
}: {
  awayColor: string;
  homeColor: string;
  awayLabel: string;
  homeLabel: string;
  ball?: number;
  lineToGain?: number;
  offense?: 'home' | 'away';
}) {
  const zone = 9; // end zone width, % of the whole field
  const x = (yd: number) => `${zone + (yd / 100) * (100 - 2 * zone)}%` as const;
  return (
    <View
      style={{ height: 64, overflow: 'hidden', backgroundColor: '#1E5C34', flexDirection: 'row' }}
      accessibilityLabel={ball != null ? `Ball ${offense === 'away' ? 100 - ball : ball} yards from the ${offense === 'away' ? homeLabel : awayLabel} end zone` : 'Field'}
    >
      <EndZone color={awayColor} label={awayLabel} width={`${zone}%`} />
      <View style={{ flex: 1 }} />
      <EndZone color={homeColor} label={homeLabel} width={`${zone}%`} />
      {/* Yard lines every 10, with numbers */}
      {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((yd) => (
        <View key={yd} style={{ position: 'absolute', left: x(yd), top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.28)' }}>
          <T size="xs" style={{ position: 'absolute', bottom: 2, left: -7, width: 14, textAlign: 'center', fontSize: 9, color: 'rgba(255,255,255,0.55)' }}>
            {yd <= 50 ? yd : 100 - yd}
          </T>
        </View>
      ))}
      {lineToGain != null && lineToGain > 0 && lineToGain < 100 ? (
        <View style={{ position: 'absolute', left: x(lineToGain), top: 0, bottom: 0, width: 3, marginLeft: -1, backgroundColor: c.warn }} />
      ) : null}
      {ball != null ? (
        <View style={{ position: 'absolute', left: x(ball), top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: c.accent2 }}>
          {/* The football, centred on the line of scrimmage, tipped toward the end zone the offense is driving at. */}
          <View style={{ position: 'absolute', top: 20, left: -12, width: 26, alignItems: 'center' }}>
            <T style={{ fontSize: 20, lineHeight: 24, transform: [{ scaleX: offense === 'away' ? -1 : 1 }] }}>🏈</T>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function EndZone({ color, label, width }: { color: string; label: string; width: `${number}%` }) {
  return (
    <View style={{ width, backgroundColor: color, alignItems: 'center', justifyContent: 'center', opacity: 0.9 }}>
      <T bold style={{ color: '#fff', fontSize: 9, transform: [{ rotate: '-90deg' }], width: 60, textAlign: 'center' }} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

/**
 * Every score in the game, newest first, grouped by quarter / period, in a folding card. With a player, their own
 * scores are highlighted and can be shown on their own. Long lists (basketball) go one period at a time.
 */
export function ScoringPlays({
  g,
  player,
  title = 'Scoring summary',
  fold = true,
}: {
  g: BoxScore;
  player?: Pick<PlayerSummary, 'id' | 'name' | 'shortName'>;
  title?: string;
  /** Folding card (game page); false draws it open in a plain card (player page). */
  fold?: boolean;
}) {
  const plays = g.scoringPlays ?? [];
  const mine = player ? plays.filter((p) => isPlayerScore(p, player)) : [];
  const [picked, setPicked] = useState<'mine' | 'all' | null>(null);
  const [period, setPeriod] = useState<string | null>(null);
  const [limit, setLimit] = useState(10);
  const [drives, setDrives] = useState<Set<string>>(() => new Set());
  if (!plays.length) return null;
  const toggleDrive = (id: string) =>
    setDrives((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const tab = picked ?? (mine.length ? 'mine' : 'all');
  const oldestFirst = tab === 'mine' ? mine : plays;
  // Period picker reads Q1 → Q4; the scores themselves newest first.
  const periods = [...new Set(oldestFirst.map((p) => p.period))];
  const list = [...oldestFirst].reverse();
  const paged = list.length > 15 && periods.length > 1;
  const current = period != null && periods.includes(+period) ? +period : periods.at(-1)!;
  const inPeriod = paged ? list.filter((p) => p.period === current) : list;
  // Still long (a basketball quarter is ~30 baskets): the latest ten, earlier ones on request.
  const shown = paged && inPeriod.length > limit ? inPeriod.slice(0, limit) : inPeriod;
  const groups: { period: number; plays: ScoringPlay[] }[] = [];
  for (const p of shown) {
    const last = groups.at(-1);
    if (last?.period === p.period) last.plays.push(p);
    else groups.push({ period: p.period, plays: [p] });
  }
  const [away, home] = g.teams;
  return (
    <Wrap fold={fold} title={title} note={String(plays.length)}>
      {player && mine.length > 0 ? (
        <Seg
          options={[
            { key: 'mine', label: `${player.shortName ?? player.name} (${mine.length})` },
            { key: 'all', label: `All (${plays.length})` },
          ]}
          value={tab}
          onChange={setPicked}
        />
      ) : null}
      {paged ? <Seg options={periods.map((n) => ({ key: String(n), label: periodShort(g.sport, n) }))} value={String(current)} onChange={(k) => (setPeriod(k), setLimit(10))} /> : null}
      {groups.map((grp) => (
        <View key={grp.period} style={{ gap: 6 }}>
          <SectionTitle>{periodName(g.sport, grp.period)}</SectionTitle>
          {grp.plays.map((p) => {
            const team = g.teams.find((t) => t.team.id === p.teamId)?.team;
            const isMine = !!player && isPlayerScore(p, player);
            const drive = p.drive && p.drive.plays.length > 1 ? p.drive : undefined;
            const open = !!drive && drives.has(p.id);
            const row = (
              <Row
                gap={10}
                style={[
                  { alignItems: 'flex-start', padding: 8, borderRadius: 10, backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
                  isMine && tab === 'all' && { borderColor: c.accent, backgroundColor: c.accentSoft },
                ]}
              >
                <View style={{ alignItems: 'center', gap: 3, width: 38 }}>
                  <TeamLogo src={team?.logo} size={24} />
                  {p.type ? (
                    <T size="xs" bold tone="accent" numberOfLines={1}>
                      {p.type}
                    </T>
                  ) : null}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size="sm">{p.text}</T>
                  <T size="xs" tone="dim">
                    {[p.clock, team?.abbreviation].filter(Boolean).join(' · ')}
                  </T>
                  {drive ? (
                    <T size="xs" bold tone="accent">
                      {open ? 'Hide drive' : `Drive${drive.summary ? `: ${drive.summary}` : ` (${drive.plays.length} plays)`}`} {open ? '▴' : '▾'}
                    </T>
                  ) : null}
                </View>
                {p.awayScore != null && p.homeScore != null ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <T size="sm" bold tone={p.teamId === away?.team.id ? 'default' : 'muted'}>
                      {away?.team.abbreviation} {p.awayScore}
                    </T>
                    <T size="sm" bold tone={p.teamId === home?.team.id ? 'default' : 'muted'}>
                      {home?.team.abbreviation} {p.homeScore}
                    </T>
                  </View>
                ) : null}
              </Row>
            );
            if (!drive) return <View key={p.id}>{row}</View>;
            return (
              <View key={p.id} style={{ gap: 4 }}>
                <Pressable
                  onPress={() => toggleDrive(p.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityHint="Shows the plays on the scoring drive"
                  style={({ pressed }) => pressed && { opacity: 0.7 }}
                >
                  {row}
                </Pressable>
                {open ? <DrivePlays drive={drive} sport={g.sport} scoreId={p.id} /> : null}
              </View>
            );
          })}
        </View>
      ))}
      {shown.length < inPeriod.length ? <Button title={`Show earlier (${inPeriod.length - shown.length})`} size="sm" kind="ghost" onPress={() => setLimit((n) => n + 15)} /> : null}
    </Wrap>
  );
}

/** The plays of a scoring drive, newest first: the score itself on top (highlighted), back to the drive's first play. */
function DrivePlays({ drive, sport, scoreId }: { drive: NonNullable<ScoringPlay['drive']>; sport: string; scoreId: string }) {
  return (
    <View style={{ marginLeft: 18, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: c.border, gap: 6, paddingVertical: 2 }}>
      {drive.plays
        .map((pl, i) => ({ pl, i }))
        // Nothing after the score (ESPN tacks on timeouts and the like), so the score sits on top.
        .slice(0, drive.plays.findIndex((pl) => pl.id === scoreId) + 1 || undefined)
        .reverse()
        .map(({ pl, i }) => {
        const score = pl.id === scoreId;
        return (
          <Row key={pl.id} gap={8} style={{ alignItems: 'flex-start' }}>
            <T size="xs" tone="dim" style={{ width: 18, textAlign: 'right', marginTop: 1 }}>
              {i + 1}
            </T>
            <View style={{ flex: 1, gap: 1 }}>
              <T size="sm" bold={score} tone={score ? 'default' : 'muted'}>
                {pl.text}
              </T>
              {pl.clock ? (
                <T size="xs" tone="dim">
                  {periodShort(sport, pl.period)} {pl.clock}
                </T>
              ) : null}
            </View>
          </Row>
        );
      })}
    </View>
  );
}

function Wrap({ fold, title, note, children }: { fold: boolean; title: string; note: string; children: React.ReactNode }) {
  if (fold) return <Collapsible id="scoring" title={title} note={note}>{children}</Collapsible>;
  return (
    <View style={s.card}>
      <T bold size="lg">
        {title}
      </T>
      {children}
    </View>
  );
}

/** "Q1", "P2", "OT", "1H", "7th"… for period pickers. */
function periodShort(sport: string, n: number): string {
  if (sport === 'baseball') return String(n);
  if (sport === 'soccer') return n === 1 ? '1H' : n === 2 ? '2H' : 'ET';
  const regulation = sport === 'hockey' ? 3 : 4;
  if (n <= regulation) return `${sport === 'hockey' ? 'P' : 'Q'}${n}`;
  const ot = n - regulation;
  return ot === 1 ? 'OT' : `${ot}OT`;
}

/**
 * Play-by-play, newest first, in a folding card: a dozen at a time, scores in bold with the score
 * after them, the page's player picked out.
 */
export function PlayByPlay({ g, player }: { g: BoxScore; player?: Pick<PlayerSummary, 'id' | 'name' | 'shortName'> }) {
  const plays = g.plays ?? [];
  const [count, setCount] = useState(12);
  if (!plays.length) return null;
  const shown = plays.slice(0, count);
  const [away, home] = g.teams;
  const isMine = (p: GamePlay) => !!player && isPlayerScore({ ...p, type: undefined }, player);
  return (
    <Collapsible id="plays" title="Plays" note={g.state === 'in' ? 'Live' : undefined}>
      <View style={{ gap: 0 }}>
        {shown.map((p, i) => {
          const team = g.teams.find((t) => t.team.id === p.teamId)?.team;
          const mine = isMine(p);
          return (
            <Row
              key={p.id}
              gap={10}
              style={[
                { alignItems: 'flex-start', paddingVertical: 8, paddingHorizontal: 6, borderTopWidth: i ? 1 : 0, borderTopColor: c.border },
                mine && { backgroundColor: c.accentSoft, borderRadius: 8 },
              ]}
            >
              <View style={{ width: 44, gap: 1 }}>
                <T size="xs" bold tone="muted" numberOfLines={1}>
                  {p.period ? periodShort(g.sport, p.period) : ''}
                </T>
                {p.clock ? (
                  <T size="xs" tone="dim" numberOfLines={1}>
                    {p.clock}
                  </T>
                ) : null}
              </View>
              {team ? <TeamLogo src={team.logo} size={18} /> : <View style={{ width: 18 }} />}
              <T size="sm" bold={p.scoring} style={{ flex: 1 }}>
                {p.text}
              </T>
              {p.scoring && p.awayScore != null && p.homeScore != null ? (
                <T size="xs" bold tone="accent" style={{ fontVariant: ['tabular-nums'] }}>
                  {`${p.awayScore}-${p.homeScore}`}
                </T>
              ) : null}
            </Row>
          );
        })}
      </View>
      {plays.length > count ? <Button title="Show more" size="sm" kind="ghost" onPress={() => setCount((n) => n + 25)} /> : null}
      {away && home ? (
        <T size="xs" tone="dim" style={{ textAlign: 'center' }}>
          {`Scores read ${away.team.abbreviation}-${home.team.abbreviation}${plays.length >= 150 && count >= plays.length ? ' · latest 150 plays' : ''}`}
        </T>
      ) : null}
    </Collapsible>
  );
}
