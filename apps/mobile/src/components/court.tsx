import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { matchupColors, type BoxScore, type CourtShot } from '@player-radar/shared';
import { c } from '@/lib/theme';
import { LiveDot, Row, s, Seg, T } from './ui';

// Court in feet: 94 long, 50 wide. Away team's shots at the left basket, home team's at the right.
const L = 94;
const W = 50;
const RIM = 5.25; // rim centre, feet from the baseline
/** ESPN's y has the rim at about 1 ft; shift it so shots sit around our rim. */
const ESPN_RIM = 1;

function spot(shot: CourtShot, home: boolean): { x: number; y: number } {
  const depth = Math.min(L / 2, shot.y - ESPN_RIM + RIM);
  const across = Math.min(W - 1.2, Math.max(1.2, shot.x)); // keep edge shots inside the lines
  return home ? { x: L - depth, y: W - across } : { x: depth, y: across };
}

/** One end of the court: lane, free-throw circle, three-point line, backboard and rim. */
function End({ flip, paint }: { flip?: boolean; paint: string }) {
  const line = 'rgba(255,255,255,0.85)';
  const arcR = 23.75;
  const cornerX = RIM + Math.sqrt(arcR * arcR - (W / 2 - 3) * (W / 2 - 3));
  return (
    <G transform={flip ? `translate(${L} ${W}) rotate(180)` : undefined}>
      <Rect x={0} y={17} width={19} height={16} fill={paint} opacity={0.55} />
      <Rect x={0} y={17} width={19} height={16} fill="none" stroke={line} strokeWidth={0.35} />
      <Circle cx={19} cy={25} r={6} fill="none" stroke={line} strokeWidth={0.35} />
      <Path d={`M0 3 H${cornerX} A${arcR} ${arcR} 0 0 1 ${cornerX} ${W - 3} H0`} fill="none" stroke={line} strokeWidth={0.35} />
      <Line x1={4} y1={22} x2={4} y2={28} stroke={line} strokeWidth={0.6} />
      <Circle cx={RIM} cy={25} r={0.75} fill="none" stroke={c.accent2} strokeWidth={0.4} />
    </G>
  );
}

function Shot({ shot, color, home, last }: { shot: CourtShot; color: string; home: boolean; last: boolean }) {
  const p = spot(shot, home);
  return (
    <G>
      {last ? <Circle cx={p.x} cy={p.y} r={2.4} fill="none" stroke="#fff" strokeWidth={0.45} /> : null}
      {shot.made ? (
        <Circle cx={p.x} cy={p.y} r={1.05} fill={color} stroke="#0A1222" strokeWidth={0.3} />
      ) : (
        <G opacity={0.85}>
          <Line x1={p.x - 0.8} y1={p.y - 0.8} x2={p.x + 0.8} y2={p.y + 0.8} stroke={color} strokeWidth={0.45} />
          <Line x1={p.x - 0.8} y1={p.y + 0.8} x2={p.x + 0.8} y2={p.y - 0.8} stroke={color} strokeWidth={0.45} />
        </G>
      )}
    </G>
  );
}

function line(shots: CourtShot[]): string {
  const made = shots.filter((x) => x.made).length;
  const threes = shots.filter((x) => x.value === 3);
  const pct = shots.length ? Math.round((made / shots.length) * 100) : 0;
  return `FG ${made}/${shots.length} (${pct}%) · 3PT ${threes.filter((x) => x.made).length}/${threes.length}`;
}

/** Basketball shot chart: every shot from the floor on a full court, this quarter or the whole game. */
export function CourtChart({ g }: { g: BoxScore }) {
  const shots = g.shots ?? [];
  const [range, setRange] = useState<'period' | 'game' | null>(null);
  const [away, home] = g.teams;
  if (!shots.length || !away || !home) return null;
  const colors = matchupColors(away.team, home.team);
  const live = g.state === 'in';
  const latest = shots.at(-1)!;
  const period = latest.period;
  const mode = range ?? (live ? 'period' : 'game');
  const shown = mode === 'period' ? shots.filter((x) => x.period === period) : shots;
  const lastText = live ? g.plays?.find((p) => p.id === latest.id)?.text : undefined;
  const periodLabel = period > 4 ? (period === 5 ? 'OT' : `${period - 4}OT`) : `Q${period}`;
  return (
    <View style={s.card}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={6} style={{ flexShrink: 1 }}>
          {live ? <LiveDot /> : null}
          <T bold size="lg">
            {live ? 'On the court' : 'Shot chart'}
          </T>
        </Row>
        <View style={{ width: 150 }}>
          <Seg
            options={[
              { key: 'period', label: periodLabel },
              { key: 'game', label: 'Game' },
            ]}
            value={mode}
            onChange={setRange}
          />
        </View>
      </Row>
      <View style={{ width: '100%', aspectRatio: L / W, backgroundColor: '#B98455' }} accessibilityLabel={`Shot chart: ${away.team.abbreviation} ${line(shown.filter((x) => x.teamId === away.team.id))}; ${home.team.abbreviation} ${line(shown.filter((x) => x.teamId === home.team.id))}`}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${L} ${W}`}>
          <Rect x={0} y={0} width={L} height={W} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={0.7} />
          <Line x1={L / 2} y1={0} x2={L / 2} y2={W} stroke="rgba(255,255,255,0.85)" strokeWidth={0.35} />
          <Circle cx={L / 2} cy={W / 2} r={6} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={0.35} />
          <End paint={colors.away} />
          <End flip paint={colors.home} />
          {shown.map((x) => {
            const isHome = x.teamId === home.team.id;
            return <Shot key={x.id} shot={x} home={isHome} color={isHome ? colors.home : colors.away} last={live && x.id === latest.id} />;
          })}
        </Svg>
      </View>
      {[away, home].map((t) => (
        <Row key={t.team.id} gap={8}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t === home ? colors.home : colors.away }} />
          <T size="sm" bold style={{ width: 44 }}>
            {t.team.abbreviation}
          </T>
          <T size="sm" tone="muted" style={{ flex: 1 }}>
            {line(shown.filter((x) => x.teamId === t.team.id))}
          </T>
        </Row>
      ))}
      <T size="xs" tone="dim">
        ● made · ✕ missed{live ? ' · ring = latest shot' : ''}
      </T>
      {lastText ? (
        <View style={{ gap: 2 }}>
          <T size="xs" tone="dim" bold>
            LAST SHOT
          </T>
          <T size="sm" tone="muted">
            {lastText}
          </T>
        </View>
      ) : null}
    </View>
  );
}
