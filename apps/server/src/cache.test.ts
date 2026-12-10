import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TtlCache } from './cache';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('getStale serves an expired copy at once and refreshes it in the background', async () => {
  const cache = new TtlCache();
  let n = 0;
  const load = async () => {
    await sleep(20);
    return ++n;
  };
  assert.equal(await cache.getStale('k', 10, 1000, load), 1); // nothing cached: waits for the load
  await sleep(15); // expired
  assert.equal(await cache.getStale('k', 10, 1000, load), 1); // stale copy, no wait
  assert.equal(n, 1);
  await sleep(30); // background refresh done
  assert.equal(n, 2);
  assert.equal(await cache.getStale('k', 10, 1000, load), 2);
});

test('getStale waits for a fresh load once the copy is older than maxStaleMs', async () => {
  const cache = new TtlCache();
  let n = 0;
  const load = async () => ++n;
  await cache.getStale('k', 5, 10, load);
  await sleep(25);
  assert.equal(await cache.getStale('k', 5, 10, load), 2);
});

test('getStale keeps serving the stale copy when the refresh fails', async () => {
  const cache = new TtlCache();
  await cache.getStale('k', 5, 1000, async () => 'good');
  await sleep(10);
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(await cache.getStale('k', 5, 1000, async () => Promise.reject(new Error('ESPN down'))), 'good');
    await sleep(5);
    assert.equal(await cache.getStale('k', 5, 1000, async () => Promise.reject(new Error('ESPN down'))), 'good');
  } finally {
    console.warn = warn;
  }
});
