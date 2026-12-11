import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlayerSummary } from '@player-radar/shared';
import { gameAlerts, isLate, teamStartAlert, gameFollowAlert, playerAlerts, statMap, toSnap, type GameSnap } from './alerts';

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

test('in-game football injuries: recent notes only, tracked players named in full', async () => {
  const { injuryNotes, injuryAlerts, sameAthlete } = await import('./alerts');
  const now = Date.parse('2026-12-06T18:35:00Z');
  const summary = {
    drives: {
      previous: [
        {
          plays: [
            { id: '1', text: 'J.Gibbs up the middle for -3 yards (L.London). DET-P.Sewell was injured during the play.', wallclock: '2026-12-06T18:00:00Z', period: { number: 1 }, clock: { displayValue: '9:00' } },
            { id: '2', text: 'A.Dalton pass short middle to D.London for 17 yards (C.Clark). ATL-D.London was injured during the play.', wallclock: '2026-12-06T18:31:27Z', period: { number: 1 }, clock: { displayValue: '6:58' } },
          ],
        },
      ],
      current: { plays: [{ id: '3', text: 'Pass incomplete. ** Injury Update: ATL-D.London has returned to the game.', wallclock: '2026-12-06T18:34:00Z', period: { number: 2 }, clock: { displayValue: '14:10' } }] },
    },
  };
  const notes = injuryNotes(summary);
  assert.deepEqual(
    notes.map((n) => [n.team, n.name, n.returned, n.when]),
    [
      ['DET', 'P.Sewell', false, 'Q1 9:00'],
      ['ATL', 'D.London', false, 'Q1 6:58'],
      ['ATL', 'D.London', true, 'Q2 14:10'],
    ],
  );
  const g = { key: 'nfl:9', sport: 'football', league: 'nfl', eventId: '9', state: 'in' as const, date: '', period: 2, regulation: 4, clock: 850, detail: '', teams: [{ id: '8', abbr: 'DET', score: 7, homeAway: 'away' as const }, { id: '1', abbr: 'ATL', score: 3, homeAway: 'home' as const }] };
  const london = { id: '4426502', sport: 'football', league: 'nfl', name: 'Drake London' };
  const alerts = injuryAlerts(notes, g, [london], now);
  // The 18:00 Sewell note is too old to send.
  assert.deepEqual(alerts.map((a) => a.title), ['Drake London is hurt', 'Back in: Drake London']);
  assert.ok(alerts.every((a) => a.type === 'injury'));
  assert.deepEqual(injuryAlerts(notes, g, [], now).map((a) => a.title), ['Injury: D.London (ATL)', 'Back in: D.London (ATL)']);
  assert.deepEqual(injuryAlerts(notes, { ...g, state: 'post' }, [london], now), []);
  assert.ok(sameAthlete('Bry.Thomas', { ...london, name: 'Bryan Thomas' }));
  assert.ok(sameAthlete('K.Walker', { ...london, name: 'Kenneth Walker III' }));
  assert.ok(!sameAthlete('D.London', { ...london, name: 'Drake Maye' }));
});

test('athlete-record injury reports become game statuses (out always, questionable only if recent)', async () => {
  const { injuryForGame, toInjury } = await import('./espn');
  // Bhayshul Tuten, Dec 6 2026: ruled out that morning but missing from the game summary's injury list.
  const tuten = toInjury({
    injuries: [{ status: 'Out', date: '2026-12-06T16:40:00.000+00:00', type: { description: 'out' }, details: { type: 'Ankle', side: 'Right' } }],
  });
  assert.deepEqual(injuryForGame(tuten, '2026-12-06T18:00Z'), { status: 'Out', detail: 'Right Ankle', severity: 'out' });
  const q = toInjury({ injuries: [{ status: 'Questionable', date: '2026-12-04T12:00Z', details: { type: 'Hamstring' } }] });
  assert.equal(injuryForGame(q, '2026-12-06T18:00Z')?.severity, 'warn');
  assert.equal(injuryForGame(q, '2026-12-20T18:00Z'), undefined);
  assert.equal(injuryForGame(undefined, '2026-12-06T18:00Z'), undefined);
});

test('a followed team gets one alert when its game starts', () => {
  const uga = { league: 'college-football', sport: 'football', id: '61', name: 'Georgia Bulldogs', abbreviation: 'UGA' };
  const start = Date.parse('2026-12-05T21:00Z');
  const pre = snap({ state: 'pre', period: 0 });
  const on = snap({ state: 'in', period: 1, clock: 900, home: 0, away: 0 });
  const a = teamStartAlert(pre, on, [uga], start + 60_000);
  assert.equal(a?.key, 'teamstart');
  assert.equal(a?.type, 'gameStart');
  assert.equal(a?.title, 'UGA game is on');
  assert.match(a!.body, /^TEX @ UGA just started on ABC/);
  // Already live before (no repeat), not started yet, or a team nobody follows: nothing.
  assert.equal(teamStartAlert(on, on, [uga], start + 120_000), undefined);
  assert.equal(teamStartAlert(pre, pre, [uga], start), undefined);
  assert.equal(teamStartAlert(pre, on, [], start), undefined);
  // First look after a restart: only right after the start.
  assert.ok(teamStartAlert(undefined, on, [uga], start + 5 * 60_000));
  assert.equal(teamStartAlert(undefined, on, [uga], start + 30 * 60_000), undefined);
});

test('a followed game gets one alert when it starts, sharing the team alert key', () => {
  const start = Date.parse('2026-12-05T21:00Z');
  const pre = snap({ state: 'pre', period: 0 });
  const on = snap({ state: 'in', period: 1, clock: 900, home: 0, away: 0 });
  const a = gameFollowAlert(pre, on, start + 60_000);
  assert.equal(a?.key, 'teamstart');
  assert.equal(a?.type, 'gameStart');
  assert.equal(a?.title, 'TEX @ UGA is on');
  assert.match(a!.body, /just started on ABC/);
  assert.equal(gameFollowAlert(on, on, start + 120_000), undefined);
  assert.equal(gameFollowAlert(pre, pre, start), undefined);
  assert.ok(gameFollowAlert(undefined, on, start + 5 * 60_000));
  assert.equal(gameFollowAlert(undefined, on, start + 30 * 60_000), undefined);
});
