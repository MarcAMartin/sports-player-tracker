import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rookieSeason } from './format';

const dec2026 = new Date(2026, 11, 9);

test('rookie season from the debut year, split seasons as "2018-19"', () => {
  assert.equal(rookieSeason({ league: 'nba', debutYear: 2018 }, dec2026), '2018-19');
  assert.equal(rookieSeason({ league: 'nhl', debutYear: 2099 - 100 }, dec2026), '1999-00');
  assert.equal(rookieSeason({ league: 'nfl', debutYear: 2020 }, dec2026), '2020');
});

test('no debut year: count back from the experience, then the draft year', () => {
  // Cooper Flagg in Dec 2026: "2nd Season" → rookie 2025-26.
  assert.equal(rookieSeason({ league: 'nba', experience: '2nd Season', draftYear: 2025 }, dec2026), '2025-26');
  // Caitlin Clark: "3rd Season" in the WNBA's calendar-year seasons.
  assert.equal(rookieSeason({ league: 'wnba', experience: '3rd Season' }, dec2026), '2024');
  assert.equal(rookieSeason({ league: 'nfl', experience: '1st Season' }, new Date(2027, 0, 10)), '2026');
  assert.equal(rookieSeason({ league: 'mlb', draftYear: 2021 }, dec2026), '2021');
});

test('nothing for college and soccer', () => {
  assert.equal(rookieSeason({ league: 'mens-college-basketball', experience: 'Freshman' }, dec2026), undefined);
  assert.equal(rookieSeason({ league: 'eng.1', debutYear: 2020 }, dec2026), undefined);
});
