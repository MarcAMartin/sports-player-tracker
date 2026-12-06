import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_NOTIFICATION_PREFS, toLiveRow, type LiveRow } from '@player-radar/shared';
import type { LiveActivityPush, PushSender } from './apns';
import { createLiveActivityStore } from './live-activity';

const DEVICE = 'a'.repeat(64);
const START = 'b'.repeat(64);
const ACT = 'c'.repeat(64);

function fakeSender() {
  const sent: { token: string; aps: LiveActivityPush; priority?: number }[] = [];
  const sender: PushSender = {
    live: true,
    send: async () => ({ ok: true, status: 200, gone: false }),
    sendLiveActivity: async (_e, token, aps, priority) => {
      sent.push({ token, aps, priority });
      return { ok: true, status: 200, gone: false };
    },
    close() {},
  };
  return { sender, sent };
}

const row = (state: 'in' | 'post', score: string, yds: string): LiveRow =>
  toLiveRow({
    player: { id: '4360310', name: 'Trevor Lawrence', sport: 'football', league: 'nfl', team: { id: '30', name: 'Jaguars', abbreviation: 'JAX', color: '006778' } },
    eventId: '401873100',
    state,
    statusText: state === 'in' ? '11:13 - 2nd' : 'Final',
    date: '2026-12-06T18:00:00Z',
    competitors: [
      { id: '30', abbreviation: 'JAX', score, homeAway: 'away' },
      { id: '3', abbreviation: 'CHI', score: '0', homeAway: 'home' },
    ],
    teamId: '30',
    stats: [{ category: 'passing', labels: ['C/ATT', 'YDS', 'TD', 'INT'], values: ['5/12', yds, '0', '0'] }],
  });

test('a live row reads like the card: score, clock, stat line, fantasy points', () => {
  const r = row('in', '6', '38');
  assert.equal(r.score, 'JAX 6 · CHI 0');
  assert.equal(r.lead, 'up');
  assert.equal(r.status, '11:13 - 2nd');
  assert.equal(r.line, '5/12 C/ATT · 38 YDS · 0 TD · 0 INT');
  assert.deepEqual(r.big, { value: '1.5', label: 'FPTS' });
  assert.equal(r.path, '/game/football/nfl/401873100?player=4360310');
});

test('Live Activity: push-to-start once per game, updates on change, ends after the finals', async () => {
  const store = createLiveActivityStore(mkdtempSync(path.join(tmpdir(), 'la-')), () => {});
  const { sender, sent } = fakeSender();
  const device = { token: DEVICE, env: 'production' as const, prefs: DEFAULT_NOTIFICATION_PREFS };

  // Unknown phone: nothing happens.
  assert.equal(await store.sync(sender, device, [row('in', '6', '38')]), 'idle');

  await store.register({ token: DEVICE, startToken: START });
  assert.equal(await store.sync(sender, device, [row('in', '6', '38')]), 'started');
  assert.equal(sent[0].token, START);
  assert.equal(sent[0].aps.event, 'start');
  assert.equal(sent[0].aps['attributes-type'], 'LiveActivityAttributes');
  assert.equal(sent[0].aps['content-state'].name, 'PlayersLive');
  assert.equal(JSON.parse(sent[0].aps['content-state'].props).rows[0].score, 'JAX 6 · CHI 0');

  // The user swipes it away before the app reports a token: no restart for the same game.
  assert.equal(await store.sync(sender, device, [row('in', '6', '38')]), 'idle');

  // The app reports the activity's update token.
  await store.register({ token: DEVICE, activities: [{ id: 'act-1', token: ACT }] });
  assert.equal(await store.sync(sender, device, [row('in', '6', '38')]), 'updated');
  assert.equal(await store.sync(sender, device, [row('in', '6', '38')]), 'idle', 'same content is not resent');
  assert.equal(await store.sync(sender, device, [row('in', '13', '90')]), 'updated');
  assert.equal(sent.at(-1)!.priority, 10, 'score changes go out at high priority');

  // Finals stay up (the worker keeps passing them), then the list empties and it ends.
  assert.equal(await store.sync(sender, device, [row('post', '13', '90')]), 'updated');
  assert.equal(await store.sync(sender, device, []), 'ended');
  assert.equal(sent.at(-1)!.aps.event, 'end');
  assert.equal(sent.at(-1)!.token, ACT);
  assert.deepEqual((await store.read())[DEVICE].activities, []);
});

test('Live Activity switched off: a running activity is ended and none is started', async () => {
  const store = createLiveActivityStore(mkdtempSync(path.join(tmpdir(), 'la-')), () => {});
  const { sender, sent } = fakeSender();
  const off = { token: DEVICE, env: 'production' as const, prefs: { ...DEFAULT_NOTIFICATION_PREFS, liveActivity: false } };
  await store.register({ token: DEVICE, startToken: START, activities: [{ id: 'x', token: ACT }] });
  assert.equal(await store.sync(sender, off, [row('in', '6', '38')]), 'ended');
  assert.equal(await store.sync(sender, off, [row('in', '6', '38')]), 'idle');
  assert.deepEqual(sent.map((s) => s.aps.event), ['end']);
});
