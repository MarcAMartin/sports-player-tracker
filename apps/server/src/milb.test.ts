import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aaSeason, isAA } from './milb';

test('Double-A shows last season until April', () => {
  assert.equal(aaSeason(new Date('2026-12-10T12:00:00Z')), 2026);
  assert.equal(aaSeason(new Date('2027-03-20T12:00:00Z')), 2026);
  assert.equal(aaSeason(new Date('2027-04-02T12:00:00Z')), 2027);
  assert.ok(isAA('double-a'));
  assert.ok(!isAA('mlb'));
});
