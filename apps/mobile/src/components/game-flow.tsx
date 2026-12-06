import { useState } from 'react';
import { View } from 'react-native';
import { fieldPosition, isPlayerScore, periodName, teamColor, type BoxScore, type PlayerSummary, type ScoringPlay } from '@player-radar/shared';
import { c } from '@/lib/theme';
import { TeamLogo } from './avatar';
import { LiveDot, Row, s, Seg, SectionTitle, T } from './ui';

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
          awayColor={teamColor(away.team.color)}
          homeColor={teamColor(home.team.color)}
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
      style={{ height: 64, borderRadius: 8, overflow: 'hidden', backgroundColor: '#1E5C34', flexDirection: 'row' }}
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
          <View
            style={{
              position: 'absolute',
              top: 20,
              left: -9,
              width: 20,
              height: 13,
              borderRadius: 10,
              backgroundColor: '#8B4A1F',
              borderWidth: 1.5,
              borderColor: '#F3E3CF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T style={{ color: '#F3E3CF', fontSize: 8, lineHeight: 9, fontWeight: '800' }}>{offense === 'away' ? '›' : '‹'}</T>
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
 * Every score in the game, grouped by quarter / period. With a player, their own scores are
 * highlighted and can be shown on their own.
 */
export function ScoringPlays({ g, player, title = 'Scoring plays' }: { g: BoxScore; player?: Pick<PlayerSummary, 'id' | 'name' | 'shortName'>; title?: string }) {
  const plays = g.scoringPlays ?? [];
  const mine = player ? plays.filter((p) => isPlayerScore(p, player)) : [];
  const [picked, setPicked] = useState<'mine' | 'all' | null>(null);
  const tab = picked ?? (mine.length ? 'mine' : 'all');
  if (!plays.length) return null;
  const shown = tab === 'mine' ? mine : plays;
  const groups: { period: number; plays: ScoringPlay[] }[] = [];
  for (const p of shown) {
    const last = groups.at(-1);
    if (last?.period === p.period) last.plays.push(p);
    else groups.push({ period: p.period, plays: [p] });
  }
  const [away, home] = g.teams;
  return (
    <View style={s.card}>
      <T bold size="lg">
        {title}
      </T>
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
      {groups.map((grp) => (
        <View key={grp.period} style={{ gap: 6 }}>
          <SectionTitle>{periodName(g.sport, grp.period)}</SectionTitle>
          {grp.plays.map((p) => {
            const team = g.teams.find((t) => t.team.id === p.teamId)?.team;
            const isMine = !!player && isPlayerScore(p, player);
            return (
              <Row
                key={p.id}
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
          })}
        </View>
      ))}
    </View>
  );
}
