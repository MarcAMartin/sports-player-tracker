import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoxScore } from '@player-radar/shared';
import { impact, keyStats, scoreWeek, windowDays } from './trending';

const line = (cat: string, o: Record<string, string>) => new Map(Object.entries(o).map(([k, v]) => [`${cat}|${k}`, v]));

test('basketball impact is the game score', () => {
  const l = line('', { PTS: '30', FG: '12-20', FT: '4-5', OREB: '2', DREB: '8', AST: '5', STL: '2', BLK: '1', PF: '3', TO: '4' });
  // 30 + 4.8 - 14 - 0.4 + 1.4 + 2.4 + 2 + 3.5 + 0.7 - 1.2 - 4
  assert.equal(Math.round(impact('basketball', l) * 10) / 10, 25.2);
});

test('football impact is PPR fantasy points plus defense', () => {
  const qb = line('Passing', { 'C/ATT': '20/30', YDS: '250', TD: '2', INT: '1' });
  assert.equal(impact('football', qb), 10 + 8 - 2);
  const lb = new Map([...line('Defensive', { TOT: '10', SACKS: '1', PD: '2', TD: '0' }), ...line('Interceptions', { INT: '1', TD: '1' })]);
  assert.equal(impact('football', lb), 10 + 4 + 3 + 5 + 6);
});

test('hockey reads S as shots on goal and scores goalies on saves', () => {
  assert.equal(impact('hockey', line('Forwards', { G: '1', A: '1', S: '4', SOG: '0', BS: '0' })), 8.5 + 5 + 6);
  assert.equal(impact('hockey', line('Goalies', { GA: '0', SA: '30', SV: '30', TOI: '60:00' }), true), 21 + 6 + 4);
});

test('key stats average basketball per game', () => {
  const totals = new Map([['|PTS', 60], ['|REB', 20], ['|AST', 10], ['|FG:m', 22], ['|FG:a', 40]]);
  assert.deepEqual(
    keyStats('basketball', { games: 2, totals, wins: 0, losses: 0, production: 0 }).map((s) => `${s.value} ${s.label}`),
    ['30.0 PPG', '10.0 RPG', '5.0 APG', '55.0 FG%'],
  );
});

test('scoreWeek sums games, scales to the best week and adds news buzz', () => {
  const game = (date: string, a: string, b: string): BoxScore => ({
    eventId: date,
    sport: 'basketball',
    league: 'nba',
    state: 'post',
    statusText: 'Final',
    date,
    teams: [
      {
        team: { id: '1', name: 'Team', abbreviation: 'TM' },
        linescores: [],
        winner: true,
        categories: [
          {
            labels: ['MIN', 'PTS'],
            athletes: [
              { id: '10', name: 'Star', stats: ['30', a] },
              { id: '11', name: 'Bench', stats: ['10', b] },
              { id: '12', name: 'DNP', stats: [], didNotPlay: true },
            ],
          },
        ],
      },
    ],
  });
  const rows = scoreWeek({ key: 'nba', sport: 'basketball' }, [game('2026-12-01', '30', '10'), game('2026-12-03', '30', '20')], new Map([['11', 3]]));
  assert.deepEqual(
    rows.map((r) => [r.player.id, r.games, r.score, r.news]),
    [
      ['10', 2, 85, 0],
      ['11', 2, 42.5 + 15, 3],
    ],
  );
  assert.equal(rows[0].player.team?.abbreviation, 'TM');
});

test('the window is the last 7 Eastern days', () => {
  const days = windowDays(new Date('2026-12-08T03:00:00Z'));
  assert.deepEqual([days[0], days[6], days.length], ['2026-12-01', '2026-12-07', 7]);
});
