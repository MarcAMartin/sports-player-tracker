import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cbbKnown, rememberCbbTeams, searchCbb } from './college-baseball';

const summary = (date: string, team: { id: string; abbreviation: string }, athletes: { id: string; name: string; pos?: string }[]) => ({
  header: { competitions: [{ date }] },
  boxscore: {
    players: [
      {
        team: { ...team, displayName: `${team.abbreviation} Team` },
        statistics: [{ athletes: athletes.map((a) => ({ athlete: { id: a.id, displayName: a.name, position: { abbreviation: 'UN' } }, position: a.pos ? { abbreviation: a.pos } : undefined })) }],
      },
    ],
  },
});

test('the box-score index keeps each player on the team of their latest game', async () => {
  rememberCbbTeams(summary('2026-04-01T18:00Z', { id: '1', abbreviation: 'AAA' }, [{ id: '900001', name: 'Jamie Zyxwv', pos: 'P' }]));
  rememberCbbTeams(summary('2026-05-01T18:00Z', { id: '2', abbreviation: 'BBB' }, [{ id: '900001', name: 'Jamie Zyxwv' }]));
  // An older game read later doesn't move them back.
  rememberCbbTeams(summary('2026-03-01T18:00Z', { id: '1', abbreviation: 'AAA' }, [{ id: '900001', name: 'Jamie Zyxwv' }]));
  const p = cbbKnown('900001');
  assert.equal(p?.team?.abbreviation, 'BBB');
  // "UN" (unknown) never replaces a real position.
  assert.equal(p?.position, 'P');
  assert.deepEqual((await searchCbb('zyx jam')).map((x) => x.id), ['900001']);
  assert.deepEqual(await searchCbb('zyxq'), []);
});
