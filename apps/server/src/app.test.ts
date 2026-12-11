import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp, parseWindow } from './app';
import { athleteLines, scoreboardDates, toGameLog, toRoster } from './espn';
import { createMysqlStorage } from './storage-mysql';

// Set TEST_DATABASE_URL to run every test against MySQL instead of JSON files.
// Point it at a scratch database: its tables are emptied first.
const testDb = process.env.TEST_DATABASE_URL ? createMysqlStorage(process.env.TEST_DATABASE_URL) : undefined;

let server: Server;
let base: string;
let dir: string;
const sent: { to: string; code: string; purpose: string }[] = [];

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'radar-'));
  const mailer = { configured: true, sendCode: async (to: string, code: string, purpose: string) => void sent.push({ to, code, purpose }) };
  if (testDb) {
    await testDb.check();
    const pool = (await import('mysql2/promise')).default.createPool(process.env.TEST_DATABASE_URL!);
    await pool.query('DELETE FROM watchlist');
    await pool.query('DELETE FROM sessions');
    await pool.query('DELETE FROM users');
    await pool.end();
  }
  server = createApp({ dataDir: dir, storage: testDb, mailer, log: false }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await testDb?.close?.();
  await rm(dir, { recursive: true, force: true });
});

const json = { 'Content-Type': 'application/json' };
const post = (p: string, body: unknown, token?: string) =>
  fetch(`${base}${p}`, { method: 'POST', headers: { ...json, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
const get = (p: string, token?: string) => fetch(`${base}${p}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const lastCode = () => sent[sent.length - 1].code;

async function signUp(email: string, password = 'correct horse') {
  const ch = await (await post('/api/auth/signup', { name: 'Test', email, password })).json();
  const res = await post('/api/auth/verify', { challengeId: ch.challengeId, code: lastCode() });
  assert.equal(res.status, 200);
  return (await res.json()) as { token: string; user: { id: string; email: string } };
}

test('player data is public (guests can browse); the account watchlist needs a session', async () => {
  assert.equal((await get('/api/health')).status, 200);
  assert.equal((await get('/api/leagues')).status, 200);
  assert.equal((await get('/api/watchlist')).status, 401);
  assert.equal((await get('/api/feed')).status, 401);
  assert.equal((await get('/api/timeline', 'bogus')).status, 401);
  assert.equal((await get('/api/does-not-exist')).status, 404);
});

test('guest feed and timeline validate the posted player list', async () => {
  const empty = await post('/api/public/feed', { players: [] });
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), []);
  assert.deepEqual(await (await post('/api/public/timeline', { players: [] })).json(), []);
  assert.equal((await post('/api/public/feed', {})).status, 400);
  assert.equal((await post('/api/public/feed', { players: [{ id: '1' }] })).status, 400);
  const tooMany = Array.from({ length: 26 }, (_, i) => ({ id: String(i), sport: 'basketball', league: 'nba', name: `P${i}` }));
  assert.equal((await post('/api/public/timeline', { players: tooMany })).status, 400);
});

test('sign-up emails a code and creates the account only after it is confirmed', async () => {
  const res = await post('/api/auth/signup', { name: 'Marc', email: 'Fan@Example.com', password: 'hunter22hunter' });
  assert.equal(res.status, 200);
  const ch = await res.json();
  assert.equal(ch.sentTo, 'f••@example.com');
  assert.equal(sent.at(-1)!.to, 'fan@example.com');
  assert.equal(sent.at(-1)!.purpose, 'signup');
  // Not usable yet: password login fails until the email is confirmed.
  assert.equal((await post('/api/auth/login', { email: 'fan@example.com', password: 'hunter22hunter' })).status, 401);

  const bad = await post('/api/auth/verify', { challengeId: ch.challengeId, code: '000000' === lastCode() ? '111111' : '000000' });
  assert.equal(bad.status, 400);
  const ok = await post('/api/auth/verify', { challengeId: ch.challengeId, code: lastCode() });
  assert.equal(ok.status, 200);
  const session = await ok.json();
  assert.equal(session.user.email, 'fan@example.com');
  assert.equal((await get('/api/auth/me', session.token)).status, 200);
  // Codes are single-use.
  assert.equal((await post('/api/auth/verify', { challengeId: ch.challengeId, code: lastCode() })).status, 400);
});

test('login needs the right password and then the emailed code', async () => {
  await signUp('two@example.com', 'password123');
  assert.equal((await post('/api/auth/login', { email: 'two@example.com', password: 'nope-nope' })).status, 401);
  const ch = await (await post('/api/auth/login', { email: 'two@example.com', password: 'password123' })).json();
  assert.equal(sent.at(-1)!.purpose, 'login');
  const res = await post('/api/auth/verify', { challengeId: ch.challengeId, code: lastCode() });
  assert.equal(res.status, 200);
});

test('a challenge locks after too many wrong codes', async () => {
  await signUp('three@example.com');
  const ch = await (await post('/api/auth/login', { email: 'three@example.com', password: 'correct horse' })).json();
  const wrong = lastCode() === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i++) await post('/api/auth/verify', { challengeId: ch.challengeId, code: wrong });
  assert.equal((await post('/api/auth/verify', { challengeId: ch.challengeId, code: lastCode() })).status, 400);
});

test('password reset uses an emailed code and signs out other sessions', async () => {
  const { token } = await signUp('four@example.com');
  const ch = await (await post('/api/auth/forgot', { email: 'four@example.com' })).json();
  assert.equal(sent.at(-1)!.purpose, 'reset');
  const res = await post('/api/auth/reset', { challengeId: ch.challengeId, code: lastCode(), password: 'brand-new-pass' });
  assert.equal(res.status, 200);
  assert.equal((await get('/api/auth/me', token)).status, 401);
  // Unknown emails get a decoy response, so accounts can't be enumerated.
  const before = sent.length;
  assert.equal((await post('/api/auth/forgot', { email: 'nobody@example.com' })).status, 200);
  assert.equal(sent.length, before);
});

test('watchlists are per user and persist', async () => {
  const a = await signUp('a@example.com');
  const b = await signUp('b@example.com');
  const player = { id: '1966', sport: 'basketball', league: 'nba', name: 'LeBron James' };
  assert.equal((await post('/api/watchlist', player, a.token)).status, 201);
  await post('/api/watchlist', player, a.token);
  assert.equal((await (await get('/api/watchlist', a.token)).json()).length, 1);
  assert.equal((await (await get('/api/watchlist', b.token)).json()).length, 0);
  const res = await fetch(`${base}/api/watchlist/nba/1966`, { method: 'DELETE', headers: { Authorization: `Bearer ${a.token}` } });
  assert.deepEqual(await res.json(), []);
  assert.equal((await post('/api/watchlist', {}, a.token)).status, 400);
});

test('deleting an account needs the password and removes everything', async () => {
  const { token } = await signUp('delete-me@example.com');
  await post('/api/watchlist', { id: '1966', sport: 'basketball', league: 'nba', name: 'LeBron James' }, token);
  const del = (password: string, t = token) =>
    fetch(`${base}/api/auth/me`, { method: 'DELETE', headers: { ...json, Authorization: `Bearer ${t}` }, body: JSON.stringify({ password }) });
  assert.equal((await del('wrong password')).status, 400);
  assert.equal((await get('/api/auth/me', token)).status, 200);
  const ok = await del('correct horse');
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('clear-site-data'), '"cache", "storage"');
  assert.equal((await get('/api/auth/me', token)).status, 401);
  assert.equal((await post('/api/auth/login', { email: 'delete-me@example.com', password: 'correct horse' })).status, 401);
  // The email is free to sign up again, with an empty watchlist.
  const again = await signUp('delete-me@example.com');
  assert.equal((await (await get('/api/watchlist', again.token)).json()).length, 0);
});

test('logout ends the session', async () => {
  const { token } = await signUp('five@example.com');
  assert.equal((await post('/api/auth/logout', {}, token)).status, 200);
  assert.equal((await get('/api/auth/me', token)).status, 401);
});

test('unknown league is a 404', async () => {
  const { token } = await signUp('six@example.com');
  assert.equal((await get('/api/leagues/xyz/teams', token)).status, 404);
});

test('toGameLog flattens monthly categories newest first', () => {
  const log = toGameLog({
    labels: ['PTS'],
    names: ['points'],
    displayNames: ['Points'],
    events: {
      a: { gameDate: '2026-11-01T00:00Z', atVs: 'vs', gameResult: 'W', score: '100-90', opponent: { id: 1, abbreviation: 'BOS' } },
      b: { gameDate: '2026-12-01T00:00Z', atVs: '@', gameResult: 'L', score: '90-100', opponent: { id: 2, abbreviation: 'NYK' } },
    },
    seasonTypes: [
      {
        displayName: '2026-27 Regular Season',
        categories: [
          { type: 'event', events: [{ eventId: 'a', stats: ['20'] }] },
          { type: 'event', events: [{ eventId: 'b', stats: ['30'] }] },
          { type: 'total', stats: ['50'] },
        ],
      },
    ],
  });
  assert.deepEqual(log.games.map((g) => g.eventId), ['b', 'a']);
  assert.equal(log.games[0].opponent?.abbreviation, 'NYK');
});

test('toRoster handles flat and grouped rosters', () => {
  assert.equal(toRoster({ athletes: [{ id: 1, displayName: 'A' }] }).groups[0].players.length, 1);
  const grouped = toRoster({ athletes: [{ position: 'offense', items: [{ id: 1, displayName: 'A' }] }] });
  assert.equal(grouped.groups[0].name, 'Offense');
});

test('athleteLines finds a player in single- and multi-category box scores', () => {
  const nba = {
    boxscore: {
      players: [
        { statistics: [{ labels: ['MIN', 'PTS', 'REB'], athletes: [{ athlete: { id: '5041939' }, stats: ['35', '32', '6'] }] }] },
      ],
    },
  };
  assert.deepEqual(athleteLines(nba, '5041939'), {
    stats: [{ category: undefined, labels: ['MIN', 'PTS', 'REB'], values: ['35', '32', '6'] }],
    didNotPlay: undefined,
    found: true,
  });

  const nfl = {
    boxscore: {
      players: [
        {
          statistics: [
            { name: 'passing', labels: ['C/ATT', 'YDS'], athletes: [{ athlete: { id: '1' }, stats: ['20/30', '250'] }] },
            { name: 'rushing', labels: ['CAR', 'YDS'], athletes: [{ athlete: { id: '1' }, stats: ['4', '22'] }] },
            { name: 'receiving', labels: ['REC', 'YDS'], athletes: [{ athlete: { id: '2' }, stats: ['5', '80'] }] },
          ],
        },
      ],
    },
  };
  assert.deepEqual(athleteLines(nfl, '1').stats.map((l) => l.category), ['Passing', 'Rushing']);

  const dnp = { boxscore: { players: [{ statistics: [{ labels: ['MIN'], athletes: [{ athlete: { id: '9' }, didNotPlay: true, stats: [] }] }] }] } };
  assert.equal(athleteLines(dnp, '9').didNotPlay, true);
  assert.equal(athleteLines(nba, 'nope').found, false);
});

test('parseWindow accepts the browser window and falls back on bad input', () => {
  const ok = parseWindow('2026-12-05T08:00:00.000Z', '2026-12-07T08:00:00.000Z');
  assert.equal(ok.from.toISOString(), '2026-12-05T08:00:00.000Z');
  assert.equal(ok.to.toISOString(), '2026-12-07T08:00:00.000Z');
  const now = Date.parse('2026-12-05T12:00:00Z');
  for (const [f, t] of [[undefined, undefined], ['nope', 'x'], ['2026-12-07T00:00Z', '2026-12-05T00:00Z'], ['2026-12-01T00:00Z', '2026-12-30T00:00Z']]) {
    const w = parseWindow(f, t, now);
    assert.equal(w.to.getTime() - w.from.getTime(), 3 * 86_400_000);
  }
});

test('scoreboardDates covers every US-Eastern day the window touches', () => {
  // Pacific "today + tomorrow" for Dec 4–5 runs 08:00Z Dec 4 → 08:00Z Dec 6 = ET Dec 4 03:00 → Dec 6 03:00.
  assert.deepEqual(scoreboardDates(new Date('2026-12-04T08:00:00Z'), new Date('2026-12-06T08:00:00Z')), ['20261204', '20261205', '20261206']);
});

test('toInjury maps ESPN statuses to red/yellow and ignores healthy players', async () => {
  const { toInjury } = await import('./espn');
  assert.equal(toInjury({ injuries: [] }), undefined);
  const out = toInjury({
    injuries: [{ status: 'Out', date: '2026-11-12T21:35:00Z', shortComment: 'Hand surgery', details: { type: 'Hand', side: 'Right', returnDate: '2026-12-13T00:00:00Z' } }],
  });
  assert.deepEqual(out, { status: 'Out', severity: 'out', type: 'Hand', side: 'Right', note: 'Hand surgery', returnDate: '2026-12-13T00:00:00Z', date: '2026-11-12T21:35:00Z' });
  assert.equal(toInjury({ injuries: [{ status: 'Day-To-Day' }] })?.severity, 'questionable');
  assert.equal(toInjury({ injuries: [{ status: 'Questionable' }] })?.severity, 'questionable');
  assert.equal(toInjury({ injuries: [{ status: 'Injured Reserve' }] })?.severity, 'out');
  assert.equal(toInjury({ injuries: [{ status: 'Doubtful' }] })?.severity, 'out');
});

test('push registration keeps followed games (valid, recent ones only)', async () => {
  const token = 'a'.repeat(64);
  const soon = new Date(Date.now() + 3600_000).toISOString();
  const old = new Date(Date.now() - 3 * 24 * 3600_000).toISOString();
  const res = await post('/api/push/register', {
    token,
    platform: 'ios',
    env: 'sandbox',
    prefs: {},
    players: [],
    games: [
      { league: 'nba', sport: 'basketball', eventId: '401909456', name: 'SA @ BOS', date: soon },
      { league: 'nba', sport: 'basketball', eventId: '1', name: 'old', date: old },
      { league: 'nope', sport: 'x', eventId: '2', name: 'bad league', date: soon },
      { league: 'nba', sport: 'basketball', eventId: '../x', name: 'bad id', date: soon },
    ],
  });
  assert.equal(res.status, 200);
  const { readFile } = await import('node:fs/promises');
  const devices = JSON.parse(await readFile(path.join(dir, 'push-devices.json'), 'utf8'));
  const d = devices.find((x: { token: string }) => x.token === token);
  assert.deepEqual(d.games, [{ league: 'nba', sport: 'basketball', eventId: '401909456', name: 'SA @ BOS', date: soon }]);
  assert.equal((await post('/api/push/register', { token, prefs: {}, players: [], games: 'x' })).status, 400);
});
