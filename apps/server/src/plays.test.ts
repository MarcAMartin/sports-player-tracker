import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldPosition, isPlayerScore } from '@player-radar/shared';
import { toBoxScore } from './espn';

const team = (id: string, abbreviation: string, homeAway: string) => ({ id, homeAway, team: { id, abbreviation }, score: '7', linescores: [] });
const summary = (state: string) => ({
  header: { competitions: [{ status: { type: { state, shortDetail: '7:39 - 1st' } }, competitors: [team('8', 'DET', 'away'), team('1', 'ATL', 'home')] }] },
  scoringPlays: [
    {
      id: '387',
      period: { number: 1 },
      clock: { displayValue: '9:13' },
      team: { id: '8' },
      scoringType: { abbreviation: 'TD' },
      text: ' Isaac TeSlaa 38 Yd pass  from Jared Goff (Jake Bates Kick)',
      awayScore: 7,
      homeScore: 0,
    },
  ],
  drives: {
    previous: [
      {
        description: '2 plays, 63 yards, 0:51',
        plays: [
          { id: '386', period: { number: 1 }, clock: { displayValue: '10:04' }, text: 'J.Goff pass short right to A.St. Brown for 25 yards.' },
          { id: '387', period: { number: 1 }, clock: { displayValue: '9:13' }, text: ' J.Goff pass deep left to I.TeSlaa for 38 yards, TOUCHDOWN.', participants: [{ athlete: { id: '44' } }, { athlete: { id: '44' } }] },
        ],
      },
    ],
    current: {
      description: '3 plays, 5 yards, 1:34',
      team: { id: '1' },
      plays: [{ text: 'J.Bailey punts 47 yards.', end: { down: 1, distance: 10, yardsToEndzone: 90, downDistanceText: '1st & 10 at DET 10', possessionText: 'DET 10', team: { id: '8' } } }],
    },
  },
});

test('scoring plays and the live football situation come out of a summary', () => {
  const g = toBoxScore(summary('in'), 'football', 'nfl', '1');
  assert.deepEqual(g.scoringPlays, [
    {
      id: '387',
      period: 1,
      clock: '9:13',
      teamId: '8',
      type: 'TD',
      text: 'Isaac TeSlaa 38 Yd pass from Jared Goff (Jake Bates Kick)',
      awayScore: 7,
      homeScore: 0,
      athleteIds: ['44'],
      drive: {
        summary: '2 plays, 63 yards, 0:51',
        plays: [
          { id: '386', period: 1, clock: '10:04', text: 'J.Goff pass short right to A.St. Brown for 25 yards.' },
          { id: '387', period: 1, clock: '9:13', text: 'J.Goff pass deep left to I.TeSlaa for 38 yards, TOUCHDOWN.' },
        ],
      },
    },
  ]);
  assert.equal(g.situation?.downDistanceText, '1st & 10 at DET 10');
  assert.equal(g.situation?.possession, '8');
  assert.equal(g.situation?.isRedZone, false);
  // DET (away) drives right from its own 10: ball at 10, line to gain at 20.
  assert.deepEqual(fieldPosition(g), { ball: 10, lineToGain: 20, offense: 'away' });
});

test('a player matches a score by id or by name in the text', () => {
  const play = toBoxScore(summary('post'), 'football', 'nfl', '1').scoringPlays![0];
  assert.ok(isPlayerScore(play, { id: '44' }));
  assert.ok(isPlayerScore(play, { id: '9', name: 'Jared Goff' }));
  assert.ok(!isPlayerScore(play, { id: '9', name: 'Kyler Murray' }));
});

test('no situation once the game is over, and no plays before it starts', () => {
  assert.equal(toBoxScore(summary('post'), 'football', 'nfl', '1').situation, undefined);
  assert.equal(toBoxScore(summary('pre'), 'football', 'nfl', '1').scoringPlays, undefined);
});

test('a score whose drive has no play text or summary gets no drive', () => {
  const sm = summary('post');
  sm.drives.previous = [{ plays: [{ id: '387', participants: [{ athlete: { id: '44' } }] }] }] as never;
  const play = toBoxScore(sm, 'football', 'nfl', '1').scoringPlays![0];
  assert.equal(play.drive, undefined);
  assert.deepEqual(play.athleteIds, ['44']);
});
