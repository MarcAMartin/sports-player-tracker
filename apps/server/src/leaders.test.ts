import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankLabel, toLeaderRows } from './espn';

const list = (rows: [id: string, total: string, value: number, rank: string][]) => ({
  categories: [{ name: 'passing', names: ['passingYards', 'interceptions'] }],
  athletes: rows.map(([id, total, value, rank]) => ({
    athlete: { id, displayName: `P${id}`, teamId: '1', teamShortName: 'KC', position: { abbreviation: 'QB' } },
    categories: [{ name: 'passing', totals: ['0', total], values: [0, value], ranks: ['-', rank] }],
  })),
});

test('rank labels read like the player card', () => {
  assert.equal(rankLabel(1, false), '1st');
  assert.equal(rankLabel(7, true), 'Tied-7th');
  assert.equal(rankLabel(12, false), '12th');
  assert.equal(rankLabel(22, false), '22nd');
  assert.equal(rankLabel(113, true), 'Tied-113th');
});

test("rows follow ESPN's ranks, so fewest interceptions comes first, and drop unranked players", () => {
  const rows = toLeaderRows(
    list([
      ['a', '13', 13, '4'],
      ['b', '6', 6, '2'],
      ['c', '3', 3, '1'],
      ['d', '6', 6, '2'],
      ['e', '1', 1, '-'],
    ]),
    'football',
    'nfl',
    'passing',
    'interceptions',
  );
  assert.deepEqual(
    rows.map((r) => [r.player.id, r.rankLabel, r.value]),
    [
      ['c', '1st', '3'],
      ['b', 'Tied-2nd', '6'],
      ['d', 'Tied-2nd', '6'],
      ['a', '4th', '13'],
    ],
  );
  assert.equal(rows[0].player.team?.abbreviation, 'KC');
});

test("junk ranks fall back to the list's own order, with ties on equal values", () => {
  const raw = list([
    ['a', '67.2', 67.2, '-'],
    ['b', '45.4', 45.4, '-'],
    ['c', '45.4', 45.4, '1'],
    ['d', '38.1', 38.1, '1'],
  ]);
  const rows = toLeaderRows(raw, 'basketball', 'nba', 'passing', 'interceptions', { id: 'b', rank: 2 });
  assert.deepEqual(
    rows.map((r) => [r.player.id, r.rankLabel]),
    [
      ['a', '1st'],
      ['b', 'Tied-2nd'],
      ['c', 'Tied-2nd'],
      ['d', '4th'],
    ],
  );
});
