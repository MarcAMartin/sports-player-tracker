import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRadar, radarVertices } from './radar';
import { primaryStatIndex } from './format';

const nba = {
  labels: ['GP', 'MIN', 'FG%', '3P%', 'FT%', 'REB', 'AST', 'BLK', 'STL', 'PF', 'TO', 'PTS'],
  names: ['gamesPlayed', 'avgMinutes', 'fieldGoalPct', 'threePointPct', 'freeThrowPct', 'avgRebounds', 'avgAssists', 'avgBlocks', 'avgSteals', 'avgFouls', 'avgTurnovers', 'avgPoints'],
  displayNames: Array(12).fill('x'),
  rows: [
    { name: 'Regular Season', values: ['17', '32.6', '50.7', '34.8', '74.2', '6.9', '6.8', '0.6', '1.1', '2.0', '2.4', '17.5'] },
    { name: 'Career', values: ['1639', '37.6', '50.7', '34.8', '73.7', '7.5', '7.4', '0.7', '1.5', '1.8', '3.5', '26.7'] },
  ],
};

test('buildRadar skips totals and caps axes', () => {
  const r = buildRadar(nba)!;
  assert.ok(r);
  assert.deepEqual(r.series, ['Regular Season', 'Career']);
  assert.equal(r.axes.length, 8);
  assert.ok(!r.axes.some((a) => a.label === 'GP'));
  for (const a of r.axes) for (const s of a.scaled) assert.ok(s > 0 && s <= 1, `${a.label} ${s}`);
});

test('buildRadar returns null with too few rate stats', () => {
  assert.equal(
    buildRadar({ labels: ['G', 'A'], names: ['goals', 'assists'], displayNames: ['G', 'A'], rows: [{ name: 'Season', values: ['1', '2'] }] }),
    null,
  );
});

test('lower-is-better stats are inverted', () => {
  const r = buildRadar({ ...nba, rows: nba.rows }, 20)!;
  const to = r.axes.find((a) => a.label === 'TO')!;
  // Season TO (2.4) is better than career (3.5), so its scaled value should be larger.
  assert.ok(to.scaled[0] > to.scaled[1]);
});

test('radarVertices puts first axis at top', () => {
  const [[x, y]] = radarVertices([1, 1, 1], 50, 50, 10);
  assert.equal(Math.round(x), 50);
  assert.equal(Math.round(y), 40);
});

test('primaryStatIndex prefers points', () => {
  assert.equal(primaryStatIndex({ labels: ['MIN', 'PTS'], names: ['minutes', 'points'] }), 1);
});

test('bettingLine: total vs O/U, cover, live and pre-game', async () => {
  const { bettingLine } = await import('./format');
  const odds = { spreadText: 'SA -8.5', spread: 8.5, favorite: 'SA', overUnder: 224.5, awayMoneyline: -327, homeMoneyline: 263 };
  const teams = (a?: string, h?: string) => [
    { abbreviation: 'SA', homeAway: 'away' as const, score: a },
    { abbreviation: 'DAL', homeAway: 'home' as const, score: h },
  ];
  const post = bettingLine({ state: 'post', competitors: teams('125', '116'), odds });
  assert.deepEqual(post.map((c) => `${c.label} ${c.value}`), ['Total 241', 'O/U 224.5 · Over by 16.5', 'Spread SA -8.5 · SA covered']);
  assert.equal(post[1].tone, 'over');
  const live = bettingLine({ state: 'in', competitors: teams('100', '110'), odds });
  assert.deepEqual(live.map((c) => c.value), ['210', '224.5 · 15 to go', 'SA -8.5 · DAL covering']);
  const pre = bettingLine({ state: 'pre', competitors: teams(), odds });
  assert.deepEqual(pre.map((c) => `${c.label} ${c.value}`), ['O/U 224.5', 'Spread SA -8.5', 'ML SA -327 / DAL +263']);
  assert.deepEqual(bettingLine({ state: 'post', competitors: teams('1', '0') }), [{ label: 'Total', value: '1' }]);
});
