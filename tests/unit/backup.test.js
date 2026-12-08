import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, backupReminder, REMIND_AFTER_DAYS } from '../../js/domain/backup.js';
import { round, hole } from './helpers.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 8);
const scored = (n) => round(Array.from({ length: n }, () => hole({ par: 4, score: 4 })));
const backedUp = (data, daysAgo) => ({
  at: new Date(NOW - daysAgo * DAY).toISOString(),
  fingerprint: fingerprint(data)
});

test('fingerprint changes when rounds change and ignores settings', () => {
  const d = { rounds: [scored(3)] };
  const f = fingerprint(d);
  assert.equal(fingerprint({ rounds: [scored(3)], other: 1 }), f);
  d.rounds[0].holes[5].score = 6;
  assert.notEqual(fingerprint(d), f);
});

test('no reminder until a round has 9 scored holes', () => {
  assert.equal(backupReminder({ rounds: [scored(8)] }, null, NOW), null);
  assert.deepEqual(backupReminder({ rounds: [scored(9)] }, null, NOW), { never: true, days: 0 });
});

test('after a backup: quiet while nothing changed or the backup is recent', () => {
  const d = { rounds: [scored(18)] };
  assert.equal(backupReminder(d, backedUp(d, 30), NOW), null); // unchanged
  const last = backedUp(d, REMIND_AFTER_DAYS - 1);
  d.rounds[0].holes[0].putts = 2;
  assert.equal(backupReminder(d, last, NOW), null); // changed but recent
});

test('reminds once the backup is a week old and rounds changed', () => {
  const d = { rounds: [scored(18)] };
  const last = backedUp(d, 8);
  d.rounds.push(scored(9));
  assert.deepEqual(backupReminder(d, last, NOW), { never: false, days: 8 });
});
