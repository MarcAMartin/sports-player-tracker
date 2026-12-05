import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fantasyBoard, fantasyPoints } from './fantasy';
import type { BoxScore } from './types';

test('fantasyPoints: standard, half-PPR and PPR', () => {
  const pts = fantasyPoints([
    { category: 'Receiving', labels: ['REC', 'YDS', 'AVG', 'TD', 'LONG', 'TGTS'], values: ['7', '95', '13.6', '1', '31', '9'] },
    { category: 'Rushing', labels: ['CAR', 'YDS', 'AVG', 'TD', 'LONG'], values: ['2', '12', '6.0', '0', '9'] },
    { category: 'Fumbles', labels: ['FUM', 'LOST', 'REC'], values: ['1', '1', '0'] },
  ]);
  // 9.5 + 6 + 1.2 - 2 = 14.7; +3.5 half; +7 PPR
  assert.deepEqual(pts, { standard: 14.7, half: 18.2, ppr: 21.7 });
  assert.equal(fantasyPoints([{ category: 'Defensive', labels: ['TOT'], values: ['5'] }]), undefined);
});

test('fantasyBoard merges a player across categories and ranks by PPR', () => {
  const team = { id: '1', name: 'A', abbreviation: 'AAA' };
  const g = {
    eventId: '1', sport: 'football', league: 'nfl', state: 'in', statusText: '', date: '',
    teams: [{
      team, linescores: [],
      categories: [
        { name: 'Passing', labels: ['C/ATT', 'YDS', 'TD', 'INT'], athletes: [{ id: 'qb', name: 'QB', stats: ['20/30', '250', '2', '0'] }] },
        { name: 'Rushing', labels: ['CAR', 'YDS', 'TD'], athletes: [{ id: 'qb', name: 'QB', stats: ['3', '20', '0'] }, { id: 'rb', name: 'RB', stats: ['15', '60', '0'] }] },
        { name: 'Receiving', labels: ['REC', 'YDS', 'TD'], athletes: [{ id: 'rb', name: 'RB', stats: ['4', '30', '0'] }] },
      ],
    }],
  } as unknown as BoxScore;
  const rows = fantasyBoard(g);
  assert.deepEqual(rows.map((r) => [r.athlete.id, r.points.ppr]), [['qb', 20], ['rb', 13]]);
});
