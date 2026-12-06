import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from './app';
import { reviewAccountFromEnv } from './auth';

let server: Server;
let base: string;
let dir: string;
const sent: string[] = [];

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'radar-review-'));
  const mailer = { configured: true, sendCode: async (to: string) => void sent.push(to) };
  server = createApp({ dataDir: dir, mailer, log: false, review: { email: 'review@example.com', code: '424242' } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  server.close();
  await rm(dir, { recursive: true, force: true });
});

const post = (p: string, body: unknown) => fetch(`${base}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('the review account signs up and in with the fixed code, and nothing is emailed', async () => {
  const signup = await (await post('/api/auth/signup', { name: 'App Review', email: 'Review@Example.com', password: 'reviewpass1' })).json();
  assert.equal((await post('/api/auth/verify', { challengeId: signup.challengeId, code: '424242' })).status, 200);
  const login = await (await post('/api/auth/login', { email: 'review@example.com', password: 'reviewpass1' })).json();
  assert.equal((await post('/api/auth/verify', { challengeId: login.challengeId, code: '111111' })).status, 400);
  assert.equal((await post('/api/auth/verify', { challengeId: login.challengeId, code: '424242' })).status, 200);
  // The password is still checked.
  assert.equal((await post('/api/auth/login', { email: 'review@example.com', password: 'wrong-pass' })).status, 401);
  assert.deepEqual(sent, []);
});

test('other accounts still get a random emailed code, and resets for the review account are emailed', async () => {
  await post('/api/auth/signup', { name: 'Fan', email: 'fan@example.com', password: 'fanpass123' });
  await post('/api/auth/forgot', { email: 'review@example.com' });
  assert.deepEqual(sent, ['fan@example.com', 'review@example.com']);
});

test('REVIEW_EMAIL / REVIEW_CODE parsing', () => {
  assert.equal(reviewAccountFromEnv({}), undefined);
  assert.deepEqual(reviewAccountFromEnv({ REVIEW_EMAIL: ' Review@Example.com ', REVIEW_CODE: '123456' }), { email: 'review@example.com', code: '123456' });
  assert.equal(reviewAccountFromEnv({ REVIEW_EMAIL: 'review@example.com', REVIEW_CODE: '12' }), undefined);
});
