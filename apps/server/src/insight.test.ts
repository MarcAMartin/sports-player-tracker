import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameLog, PlayerDetail } from '@player-radar/shared';
import { buildInsight, lastName, pickHeadline, recentForm } from './insight';

const now = new Date('2026-12-09T12:00:00Z');
const player = (o: Partial<PlayerDetail>): PlayerDetail => ({ id: '1', sport: 'basketball', league: 'nba', name: 'Test Player', highlights: [], ...o });
const log = (pts: number[]): GameLog => ({
  labels: ['MIN', 'PTS'],
  names: ['minutes', 'points'],
  displayNames: ['Minutes', 'Points'],
  games: pts.map((v, i) => ({ eventId: String(i), date: `2026-12-${String(20 - i).padStart(2, '0')}`, values: ['30', String(v)] })),
});

test('last names drop suffixes', () => {
  assert.equal(lastName('Michael Penix Jr.'), 'Penix');
  assert.equal(lastName('Patrick Mahomes'), 'Mahomes');
});

test('form compares the last 5 games with the season (newest first)', () => {
  const f = recentForm(log([30, 30, 30, 30, 30, 10, 10, 10, 10, 10]));
  assert.equal(f?.recent, 30);
  assert.equal(f?.season, 20);
  assert.equal(recentForm(log([30, 30, 30])), undefined);
});

test('hot form plus fantasy adds reads as trending up', () => {
  const i = buildInsight({
    player: player({ experience: '2nd Season', team: { id: '9', name: 'Dallas Mavericks' } }),
    log: log([30, 30, 30, 30, 30, 10, 10, 10, 10, 10]),
    fantasy: { percentOwned: 80, last7Days: 4.2 },
    now,
  });
  assert.equal(i.trend, 'up');
  assert.equal(i.label, 'Trending up');
  assert.match(i.text, /^Player is in year 2 with the Dallas Mavericks/);
  assert.match(i.text, /30\.0 PTS a game vs 20\.0 on the season, a clear uptick/);
  assert.match(i.text, /adding Player: rostered in 80\.0% of fantasy leagues, up 4\.2/);
});

test('a cold stretch and an injury read as cooling off', () => {
  const i = buildInsight({
    player: player({ injury: { status: 'Out', severity: 'out', type: 'Ankle' } }),
    log: log([10, 10, 10, 10, 10, 30, 30, 30, 30, 30]),
    now,
  });
  assert.equal(i.trend, 'down');
  assert.match(i.text, /Currently out \(ankle\)/);
});

test('college players get class, AP rank and a pro outlook', () => {
  const i = buildInsight({
    player: player({
      league: 'mens-college-basketball',
      experience: 'Freshman',
      team: { id: '1', name: 'Duke Blue Devils' },
      highlights: [{ label: 'PTS', name: 'avgPoints', displayName: 'Points Per Game', value: '22.1', rank: 'Tied-9th' }],
    }),
    apRank: 3,
    now,
  });
  assert.match(i.text, /^Player is a freshman for the Duke Blue Devils, No\. 3 in the AP poll\. This season: 22\.1 PTS \(tied-9th nationally\)\./);
  assert.match(i.text, /pro scouts circle well before draft night/);
});

test('headlines: hype first, then stories that name the player', () => {
  const news = [
    { headline: 'Team X vs Team Y: Game Highlights', type: 'Media', published: '2026-12-08T00:00:00Z' },
    { headline: 'Player scores 40 in win', type: 'Recap', published: '2026-12-07T00:00:00Z' },
    { headline: 'Mock draft 2027: top 10 picks', type: 'Story', published: '2026-12-06T00:00:00Z' },
  ];
  assert.equal(pickHeadline(news, 'Player', now).headline, 'Mock draft 2027: top 10 picks');
  assert.equal(pickHeadline(news.slice(0, 2), 'Player', now).headline, 'Player scores 40 in win');
  assert.equal(pickHeadline([{ headline: 'Old news about Player', type: 'Story', published: '2026-10-01T00:00:00Z' }], 'Player', now).headline, undefined);
});
