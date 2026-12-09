import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCareer } from './espn';

const data = {
  teams: { 'denver-nuggets': { abbreviation: 'DEN' }, 'new-york-knicks': { abbreviation: 'NY' } },
  categories: [
    {
      name: 'averages',
      displayName: 'Regular Season Averages',
      labels: ['GP', 'PTS'],
      names: ['gamesPlayed', 'avgPoints'],
      displayNames: ['Games Played', 'Points Per Game'],
      totals: ['150', '20.0'],
      statistics: [
        { season: { year: 2025, displayName: '2024-25' }, teamSlug: 'denver-nuggets', stats: ['70', '18.0'] },
        { season: { year: 2026, displayName: '2025-26' }, teamSlug: 'new-york-knicks', stats: ['80', '22.0'] },
      ],
    },
    { name: 'empty', displayName: 'Nothing', labels: ['GP'], statistics: [] },
  ],
};

test('career: seasons newest first with team, then the career line', () => {
  const { categories } = toCareer(data);
  assert.equal(categories.length, 1);
  const c = categories[0];
  assert.equal(c.title, 'Averages');
  assert.deepEqual(c.table.labels, ['Team', 'GP', 'PTS']);
  assert.deepEqual(
    c.table.rows.map((r) => [r.name, ...r.values]),
    [
      ['2025-26', 'NY', '80', '22.0'],
      ['2024-25', 'DEN', '70', '18.0'],
      ['Career', '', '150', '20.0'],
    ],
  );
});

test('career: no data (soccer, 404) is an empty list', () => {
  assert.deepEqual(toCareer(null), { categories: [] });
  assert.deepEqual(toCareer({}), { categories: [] });
});
