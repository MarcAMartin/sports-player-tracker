import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlayerSummary } from '@player-radar/shared';
import { gameAlerts, isLate, playerAlerts, statMap, toSnap, type GameSnap } from './alerts';

const arch: PlayerSummary = { id: '4870906', sport: 'football', league: 'college-football', name: 'Arch Manning' };

function ev(over: { state?: string; period?: number; clock?: number; away?: number; home?: number; date?: string; lastPlay?: object }) {
  return {
    id: '401',
    date: over.date ?? '2026-12-05T21:00Z',
    status: { period: over.period ?? 4, clock: over.clock ?? 120, type: { state: over.state ?? 'in', shortDetail: '2:00 - 4th' } },
    competitions: [
      {
        format: { regulation: { periods: 4 } },
        broadcasts: [{ names: ['ABC'] }],
        situation: over.lastPlay ? { lastPlay: over.lastPlay } : undefined,
        competitors: [
          { homeAway: 'home', score: String(over.home ?? 27), team: { id: '61', abbreviation: 'UGA' } },
          { homeAway: 'away', score: String(over.away ?? 17), team: { id: '251', abbreviation: 'TEX' } },
        ],
      },
    ],
  };
}
const snap = (o: Parameters<typeof ev>[0]): GameSnap => toSnap('football', 'college-football', ev(o));

test('snapshots list the away team first', () => {
  assert.deepEqual(snap({}).teams.map((t) => t.abbr), ['TEX', 'UGA']);
});

test('game about to start', () => {
  const now = Date.parse('2026-12-05T20:50Z');
  const a = gameAlerts(undefined, snap({ state: 'pre', date: '2026-12-05T21:00Z' }), [arch], now);
  assert.equal(a[0]?.type, 'gameStart');
  assert.match(a[0].body, /TEX @ UGA starts at 4:00 PM ET on ABC/);
  assert.equal(gameAlerts(undefined, snap({ state: 'pre', date: '2026-12-05T22:00Z' }), [arch], now).length, 0);
});

test('close game late in the 4th, not when it is a blowout or early', () => {
  assert.ok(gameAlerts(undefined, snap({ away: 24, home: 27 }), [arch]).some((a) => a.type === 'closeGame'));
  assert.ok(!gameAlerts(undefined, snap({ away: 3, home: 27 }), [arch]).some((a) => a.type === 'closeGame'));
  assert.ok(!isLate(snap({ period: 2 })));
});

test('late go-ahead score and a long play are huge plays', () => {
  const prev = snap({ away: 21, home: 24 });
  const lead = gameAlerts(prev, snap({ away: 28, home: 24 }), [arch]);
  assert.ok(lead.some((a) => a.type === 'bigPlay' && a.title === 'TEX takes the lead!'));
  const long = gameAlerts(prev, snap({ away: 21, home: 24, lastPlay: { id: '9', text: 'Manning pass to Wingo for 52 yds', statYardage: 52, type: { text: 'Pass Reception' } } }), [arch]);
  assert.ok(long.some((a) => a.key === 'play:9'));
});

test('final only after we saw the game live', () => {
  assert.equal(gameAlerts(undefined, snap({ state: 'post' }), [arch]).length, 0);
  assert.equal(gameAlerts(snap({}), snap({ state: 'post' }), [arch])[0]?.type, 'final');
});

test('player touchdowns and milestones', () => {
  const lines = (ptd: string, yds: string) => [
    { category: 'Passing', labels: ['C/ATT', 'YDS', 'TD', 'INT'], values: ['20/30', yds, ptd, '0'] },
    { category: 'Rushing', labels: ['CAR', 'YDS', 'TD'], values: ['5', '20', '0'] },
  ];
  const before = statMap(lines('1', '280'));
  const after = statMap(lines('2', '305'));
  const g = snap({});
  const a = playerAlerts(arch, g, before, after, lines('2', '305'));
  assert.ok(a.some((x) => x.type === 'playerScore' && x.key.endsWith('passTD:2')));
  assert.ok(a.some((x) => x.type === 'milestone' && x.title === 'Arch Manning: 300 passing yards'));
  // The first look at a game only records the baseline.
  assert.equal(playerAlerts(arch, g, undefined, after, lines('2', '305')).length, 0);
});
