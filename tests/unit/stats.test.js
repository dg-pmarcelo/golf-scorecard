import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowById } from '../../js/domain/rules.js';
import { total, summary, fairwayHoles, completedStats } from '../../js/domain/stats.js';
import { round, hole } from './helpers.js';

test('total adds number rows over a range', () => {
  const r = round([hole({ score: 5 }), hole({ score: 4 })]);
  r.holes[9] = hole({ score: 6 });
  assert.equal(total(r, rowById('score')), 15);
  assert.equal(total(r, rowById('score'), 0, 9), 9);
  assert.equal(total(r, rowById('score'), 9, 18), 6);
});

test('total counts only passing marks', () => {
  const r = round([hole({ scoringZone: 'pass' }), hole({ scoringZone: 'fail' }), hole({ scoringZone: 'pass' })]);
  assert.equal(total(r, rowById('scoringZone')), 2);
});

test('fairway total ignores par 3s and misses', () => {
  const r = round([
    hole({ par: 4, fairway: 'hit' }),
    hole({ par: 3, fairway: 'hit' }),
    hole({ par: 5, fairway: 'left' }),
    hole({ par: 5, fairway: 'hit' })
  ]);
  assert.equal(total(r, rowById('fairway')), 2);
  assert.equal(fairwayHoles(r), 3);
});

test('summary tracks played holes, vs par and fairway chances', () => {
  const r = round([
    hole({ par: 4, score: 5, putts: 2, shanks: 1, fairway: 'hit', scoringZone: 'pass' }),
    hole({ par: 3, score: 2, putts: 1, fairway: 'hit', convert: 'pass' }),
    hole({ score: 6 }),
    hole({ par: 5, putts: 1, shanks: 2 })
  ]);
  const s = summary(r);
  assert.equal(s.shanks, 3);
  assert.equal(s.played, 3);
  assert.equal(s.score, 13);
  assert.equal(s.putts, 4);
  assert.equal(s.vs, 0); // +1 and -1; the hole without par is skipped
  assert.equal(s.vsHoles, 2);
  assert.equal(s.fairways, 1);
  assert.equal(s.fairwayChances, 1); // the par 5 has no score yet
  assert.equal(s.scoringZone, 1);
  assert.equal(s.convert, 1);
});

test('completedStats is null until a round has all 18 scores', () => {
  assert.equal(completedStats([round([hole({ score: 4 })])]), null);
});

test('completedStats averages completed rounds only', () => {
  const full = (score, extra = {}) =>
    round(Array.from({ length: 18 }, () => hole({ par: 4, score, putts: 2, ...extra })));
  const a = full(4, { fairway: 'hit', scoringZone: 'pass' });
  const b = full(5, { fairway: 'left', convert: 'pass', shanks: 1 });
  const partial = round([hole({ par: 4, score: 3 })]);
  const st = completedStats([a, partial, b]);
  assert.equal(st.rounds, 2);
  assert.equal(st.avgScore, 81);
  assert.equal(st.avgVs, 9);
  assert.equal(st.avgPutts, 36);
  assert.equal(st.avgShanks, 9);
  assert.equal(st.fairwayRate, 0.5);
  assert.equal(st.scoringZoneRate, 0.5);
  assert.equal(st.convertRate, 0.5);
  assert.deepEqual(st.scores, [72, 90]);
});

test('completedStats leaves rates null when undefined', () => {
  const r = round(Array.from({ length: 18 }, () => hole({ score: 4 })));
  assert.equal(completedStats([r]).avgVs, null);
  assert.equal(completedStats([r]).fairwayRate, null);
});
