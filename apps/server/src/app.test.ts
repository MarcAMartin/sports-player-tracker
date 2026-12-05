import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from './app';
import { toGameLog, toRoster } from './espn';

let server: Server;
let base: string;
let dir: string;

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'radar-'));
  server = createApp({ dataDir: dir, apiToken: 'secret' }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await rm(dir, { recursive: true, force: true });
});

const auth = { Authorization: 'Bearer secret', 'Content-Type': 'application/json' };

test('health is public, other routes need the token', async () => {
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
  assert.equal((await fetch(`${base}/api/leagues`)).status, 401);
  assert.equal((await fetch(`${base}/api/leagues`, { headers: auth })).status, 200);
});

test('watchlist add / list / remove persists to disk', async () => {
  const player = { id: '1966', sport: 'basketball', league: 'nba', name: 'LeBron James' };
  let res = await fetch(`${base}/api/watchlist`, { method: 'POST', headers: auth, body: JSON.stringify(player) });
  assert.equal(res.status, 201);
  // Adding twice keeps a single entry.
  await fetch(`${base}/api/watchlist`, { method: 'POST', headers: auth, body: JSON.stringify(player) });
  res = await fetch(`${base}/api/watchlist`, { headers: auth });
  const list = await res.json();
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'LeBron James');

  res = await fetch(`${base}/api/watchlist/nba/1966`, { method: 'DELETE', headers: auth });
  assert.deepEqual(await res.json(), []);
});

test('bad watchlist body is a 400', async () => {
  const res = await fetch(`${base}/api/watchlist`, { method: 'POST', headers: auth, body: '{}' });
  assert.equal(res.status, 400);
});

test('unknown league is a 404', async () => {
  const res = await fetch(`${base}/api/leagues/xyz/teams`, { headers: auth });
  assert.equal(res.status, 404);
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
