import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { generateRequestDetails, generateVAPIDKeys } from 'web-push';
import { DEFAULT_NOTIFICATION_PREFS } from '@player-radar/shared';
import { startAlertWorker } from './alerts';
import { createApp } from './app';
import type { Storage } from './storage';
import { parseSubscription, webPayload, webToken } from './webpush';

/** A subscription like a browser's, with a real P-256 key so payloads can be encrypted for it. */
function fakeSubscription(endpoint = 'https://fcm.googleapis.com/fcm/send/abc123def456') {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } };
}

test('browser subscriptions are validated and keyed by a hash of the endpoint', () => {
  const sub = fakeSubscription();
  assert.deepEqual(parseSubscription(sub), sub);
  assert.equal(parseSubscription({ ...sub, endpoint: 'http://insecure.example/push' }), undefined);
  assert.equal(parseSubscription({ endpoint: sub.endpoint }), undefined);
  assert.match(webToken(sub.endpoint), /^web_[0-9a-f]{64}$/);
  assert.equal(webToken(sub.endpoint), webToken(sub.endpoint));
});

test('an alert becomes an encrypted Web Push request that opens the game', () => {
  const payload = webPayload({ title: 'VMI game is on', body: 'BLU @ VMI just started', threadId: 'g:1', data: { type: 'gameStart', path: '/game/basketball/x/1' } });
  assert.deepEqual(payload, { title: 'VMI game is on', body: 'BLU @ VMI just started', tag: 'g:1', url: '/game/basketball/x/1' });
  const vapid = generateVAPIDKeys();
  const req = generateRequestDetails(fakeSubscription(), JSON.stringify(payload), {
    vapidDetails: { subject: 'https://www.mystatline.com', publicKey: vapid.publicKey, privateKey: vapid.privateKey },
  });
  assert.equal(req.method, 'POST');
  assert.match(String(req.headers.Authorization), /^vapid t=/);
  assert.ok(req.body && req.body.length > 0);
});

test('/api/webpush: key, register (stored as a web device with its teams) and unregister', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'webpush-'));
  const server = createApp({ dataDir: dir, log: false, webPushKey: 'PUBLICKEY' }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (p: string, body: unknown) => fetch(`${base}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.deepEqual(await (await fetch(`${base}/api/webpush/key`)).json(), { key: 'PUBLICKEY' });
    const sub = fakeSubscription();
    assert.equal((await post('/api/webpush/register', { subscription: { endpoint: 'nope' } })).status, 400);
    const teams = [{ league: 'nba', sport: 'basketball', id: '13', name: 'Los Angeles Lakers', abbreviation: 'LAL' }];
    assert.equal((await post('/api/webpush/register', { subscription: sub, players: [], teams, prefs: { final: false } })).status, 200);
    const devices = JSON.parse(await readFile(path.join(dir, 'push-devices.json'), 'utf8'));
    assert.equal(devices.length, 1);
    assert.equal(devices[0].platform, 'web');
    assert.equal(devices[0].token, webToken(sub.endpoint));
    assert.deepEqual(devices[0].sub, sub);
    assert.equal(devices[0].teams[0].id, '13');
    assert.equal(devices[0].prefs.final, false);
    assert.equal((await post('/api/webpush/unregister', { endpoint: sub.endpoint })).status, 200);
    assert.deepEqual(JSON.parse(await readFile(path.join(dir, 'push-devices.json'), 'utf8')), []);
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('the alert worker sends a followed team\'s game start to a browser through Web Push, not APNs', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'webpush-worker-'));
  let clock = Date.parse('2026-12-10T19:00:00Z');
  t.mock.method(Date, 'now', () => clock);
  let state: 'pre' | 'in' = 'pre';
  const event = () => ({
    id: '999001',
    date: '2026-12-10T19:00:00Z',
    status: { period: state === 'in' ? 1 : 0, clock: 720, type: { state, shortDetail: state === 'in' ? '12:00 - 1st' : '2:00 PM' } },
    competitions: [
      {
        broadcasts: [{ names: ['ESPN'] }],
        competitors: [
          { homeAway: 'away', score: '0', team: { id: '1', abbreviation: 'ATL' } },
          { homeAway: 'home', score: '0', team: { id: '13', abbreviation: 'LAL' } },
        ],
      },
    ],
  });
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const body = /\/basketball\/nba\/scoreboard\?dates=/.test(String(url)) ? { events: [event()] } : {};
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });

  const sub = fakeSubscription();
  const devices = [
    {
      token: webToken(sub.endpoint),
      platform: 'web' as const,
      env: 'web' as const,
      sub,
      prefs: DEFAULT_NOTIFICATION_PREFS,
      players: [],
      teams: [{ league: 'nba', sport: 'basketball', id: '13', name: 'Los Angeles Lakers', abbreviation: 'LAL' }],
      updatedAt: new Date(clock).toISOString(),
    },
  ];
  const storage = { push: { list: async () => devices, remove: async () => {}, upsert: async () => {} }, watchlists: { list: async () => [] } } as unknown as Storage;
  const apns: string[] = [];
  const web: { endpoint: string; title: string; body: string; url: unknown }[] = [];
  const sender = { live: true, send: async (_e: string, token: string) => (apns.push(token), { ok: true, status: 200, gone: false }), sendLiveActivity: async () => ({ ok: true, status: 200, gone: false }), close() {} };
  const webSender = { live: true, publicKey: 'x', send: async (s: { endpoint: string }, m: { title: string; body: string; data?: Record<string, unknown> }) => (web.push({ endpoint: s.endpoint, title: m.title, body: m.body, url: m.data?.path }), { ok: true, status: 201, gone: false }) };
  const worker = startAlertWorker({ storage, sender, web: webSender, dataDir: dir, intervalMs: 3_600_000, log: () => {} });
  const settle = () => new Promise((r) => setTimeout(r, 30));
  try {
    await settle(); // the worker's own first look: the game hasn't started
    await worker.tick();
    state = 'in';
    clock += 60_000; // past the 30 s scoreboard cache
    await worker.tick();
    clock += 60_000;
    await worker.tick(); // sent once only
    assert.deepEqual(apns, []);
    assert.equal(web.length, 1);
    assert.equal(web[0].endpoint, sub.endpoint);
    assert.equal(web[0].title, 'LAL game is on');
    assert.match(web[0].body, /ATL @ LAL just started on ESPN/);
    assert.equal(web[0].url, '/game/basketball/nba/999001');
  } finally {
    worker.stop();
    await rm(dir, { recursive: true, force: true });
  }
});
