import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchCardText, nameSimilarity, normalizeName, parseCardText, rankCardResults, regionInPhoto, type ScannedLine } from './scanner';
import type { PlayerSummary } from './types';

const player = (id: string, name: string, extra: Partial<PlayerSummary> = {}): PlayerSummary => ({
  id,
  sport: 'basketball',
  league: 'nba',
  name,
  active: true,
  ...extra,
});

const brunson = player('3934672', 'Jalen Brunson', { jersey: '11', team: { id: '18', name: 'New York Knicks', abbreviation: 'NY' } });

/** A Prizm front, as Vision reads it: brand, the name big, team and position small. */
const prizm: ScannedLine[] = [
  { text: 'PANINI PRIZM', confidence: 0.9, height: 0.05, top: 0.04 },
  { text: 'JALEN BRUNSON', confidence: 0.95, height: 0.07, top: 0.82 },
  { text: 'NEW YORK KNICKS • GUARD', confidence: 0.8, height: 0.03, top: 0.9 },
  { text: '#11', confidence: 0.7, height: 0.03, top: 0.12 },
];

test('normalizes names: case, accents, punctuation, suffixes', () => {
  assert.equal(normalizeName('Luka Dončić'), 'luka doncic');
  assert.equal(normalizeName("De'Aaron Fox"), 'deaaron fox');
  assert.equal(normalizeName('Jaren Jackson Jr.'), 'jaren jackson');
  assert.equal(normalizeName('Ken Griffey III'), 'ken griffey');
});

test('picks the name off a card and skips brands and positions', () => {
  const [first] = parseCardText(prizm);
  assert.equal(first.name, 'Jalen Brunson');
  assert.ok(!parseCardText(prizm).some((c) => /panini|prizm/i.test(c.name)));
});

test('first and last name on two lines, "Last, First", card words next to the name', () => {
  const names = parseCardText([
    { text: 'TOPPS', height: 0.08, confidence: 0.9 },
    { text: 'SHOHEI', height: 0.06, confidence: 0.9 },
    { text: 'OHTANI', height: 0.06, confidence: 0.9 },
  ]).map((c) => c.name);
  assert.equal(names[0], 'Shohei Ohtani');
  assert.equal(parseCardText([{ text: 'Mahomes, Patrick' }])[0].name, 'Patrick Mahomes');
  assert.equal(parseCardText([{ text: 'RC Victor Wembanyama' }])[0].name, 'Victor Wembanyama');
  // A real surname that is also a brand stays a candidate.
  assert.ok(parseCardText([{ text: 'Ky Bowman' }]).some((c) => c.name === 'Ky Bowman'));
});

test('ignores stat lines, numbers and card fine print', () => {
  const names = parseCardText([
    { text: '2025-26 PRIZM ROOKIE CARD' },
    { text: 'PTS 24.3 REB 3.5 AST 6.7' },
    { text: '© 2026 Panini America, Inc.' },
    { text: 'Point Guard' },
  ]);
  assert.deepEqual(names, []);
});

test('name similarity forgives one misread letter, swaps and initials', () => {
  assert.equal(nameSimilarity('JALEN BRUNSON', 'Jalen Brunson'), 1);
  assert.ok(nameSimilarity('Jalfn Brunson', 'Jalen Brunson') > 0.9);
  assert.ok(nameSimilarity('Brunson Jalen', 'Jalen Brunson') > 0.99);
  assert.ok(nameSimilarity('J. Brunson', 'Jalen Brunson') >= 0.9);
  assert.ok(nameSimilarity('Jalen Brunson', 'Jalen Green') < 0.7);
});

test('team nickname and jersey on the card break a tie', () => {
  const other = player('1', 'Jalen Brunson', { team: { id: '2', name: 'Dallas Mavericks', abbreviation: 'DAL' }, active: false });
  const [top] = rankCardResults('Jalen Brunson', [other, brunson], 'JALEN BRUNSON NEW YORK KNICKS #11');
  assert.equal(top.player.id, brunson.id);
});

test('matches a card through the search, falling back to the last name', async () => {
  const queries: string[] = [];
  const search = async (q: string) => {
    queries.push(q);
    return /brunson/i.test(q) && !/jalfn/i.test(q) ? [brunson, player('9', 'Rick Brunson')] : [];
  };
  const hit = await matchCardText(prizm, search);
  assert.equal(hit.match?.player.id, brunson.id);

  queries.length = 0;
  const misread = await matchCardText([{ text: 'JALFN BRUNSON', height: 0.07, confidence: 0.6 }], search);
  assert.deepEqual(queries, ['Jalfn Brunson', 'Brunson', 'Jalfn']);
  assert.equal(misread.match?.player.id, brunson.id);
});

/** A Bowman Chrome front in a toploader: the name small in a bar at the bottom, team script mid-card. */
const ohtaniCard = (name: string): ScannedLine[] => [
  { text: 'Chrome', confidence: 0.9, height: 0.03, top: 0.13 },
  { text: 'Angeles', confidence: 0.5, height: 0.05, top: 0.3 },
  { text: '17', confidence: 0.8, height: 0.04, top: 0.36 },
  { text: 'DH/PITCHER', confidence: 0.8, height: 0.015, top: 0.82 },
  { text: 'LOS ANGELES DODGERS', confidence: 0.7, height: 0.015, top: 0.82 },
  { text: name, confidence: 0.6, height: 0.03, top: 0.85 },
];

test('a small name at the bottom of the card beats the team script and team line', async () => {
  const ohtani = player('39832', 'Shohei Ohtani', { sport: 'baseball', league: 'mlb', jersey: '17', team: { id: '19', name: 'Los Angeles Dodgers', abbreviation: 'LAD' } });
  assert.equal(parseCardText(ohtaniCard('SHOHEI OHTANI'))[0]?.name, 'Shohei Ohtani');
  // Glare turns the last letter into an l: the first name alone still finds him.
  const search = async (q: string) => (/^shohei( ohtani)?$/i.test(q) || /^ohtani$/i.test(q) ? [ohtani] : []);
  const glare = await matchCardText(ohtaniCard('SHOHEI OHTANl'), search);
  assert.equal(glare.match?.player.id, ohtani.id);
  // The recognizer's second reading of a line isn't taken for a last name on the next line.
  const alt = parseCardText([
    { text: 'OHTANI', height: 0.03, top: 0.85, confidence: 0.6 },
    { text: 'OHTANl', height: 0.03, top: 0.85, confidence: 0.4 },
  ]);
  assert.ok(!alt.some((c) => c.name.split(' ').length > 1));
});

test('no match: nothing forced, close names offered as alternatives', async () => {
  const none = await matchCardText([{ text: 'Unknown Person' }], async () => []);
  assert.equal(none.match, undefined);
  const close = await matchCardText([{ text: 'Jalen Brown' }], async () => [brunson]);
  assert.equal(close.match, undefined);
  assert.equal(close.alternatives[0]?.id, brunson.id);
  const failing = await matchCardText(prizm, async () => {
    throw new Error('offline');
  });
  assert.equal(failing.match, undefined);
});

test('maps the on-screen card outline onto a photo cropped by aspect fill', () => {
  // A 3:4 photo filling a tall 400×800 view: the photo's sides are cropped off.
  const r = regionInPhoto({ x: 50, y: 200, width: 300, height: 420 }, { width: 400, height: 800 }, { width: 3000, height: 4000 }, 0);
  // Shown at 600×800, so 100px is hidden each side.
  assert.ok(Math.abs(r.x - 150 / 600) < 1e-9);
  assert.ok(Math.abs(r.width - 300 / 600) < 1e-9);
  assert.ok(Math.abs(r.y - 200 / 800) < 1e-9);
  assert.ok(Math.abs(r.height - 420 / 800) < 1e-9);
  const wide = regionInPhoto({ x: 0, y: 0, width: 400, height: 800 }, { width: 400, height: 800 }, { width: 3000, height: 4000 });
  assert.ok(wide.x >= 0 && wide.y === 0 && wide.x + wide.width <= 1 && wide.height === 1);
});
