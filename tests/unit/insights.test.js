import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundSeries, scoringByPar, fairwayResults, putting, bests } from '../../js/domain/insights.js';
import { round, hole } from './helpers.js';

const full = (fn, extra = {}) =>
  round(
    Array.from({ length: 18 }, (_, i) => hole(fn(i))),
    extra
  );

test('roundSeries has one point per completed round, oldest first', () => {
  const a = full(() => ({ par: 4, score: 5, putts: 2, fairway: 'hit', scoringZone: 'pass', shanks: 1 }), {
    id: 'a',
    date: '2026-01-01'
  });
  const partial = round([hole({ par: 4, score: 4 })], { id: 'p' });
  const b = full((i) => ({ par: i < 17 ? 4 : null, score: 4, putts: 1 }), { id: 'b', date: '2026-02-01' });
  const s = roundSeries([a, partial, b]);
  assert.deepEqual(
    s.map((x) => x.id),
    ['a', 'b']
  );
  assert.equal(s[0].score, 90);
  assert.equal(s[0].vs, 18);
  assert.equal(s[0].putts, 36);
  assert.equal(s[0].shanks, 18);
  assert.equal(s[0].fairwayRate, 1);
  assert.equal(s[0].scoringZoneRate, 1);
  assert.equal(s[0].convertRate, 0);
  assert.equal(s[1].vs, null); // one hole without par
  assert.equal(s[1].fairwayRate, 0); // b has no fairway marks: 0 hits from 17 chances
});

test('scoringByPar averages strokes over par for each par, from any round', () => {
  const r = round([
    hole({ par: 3, score: 3 }),
    hole({ par: 3, score: 4 }),
    hole({ par: 4, score: 6 }),
    hole({ par: 5, score: 4 }),
    hole({ par: 4 }), // no score: ignored
    hole({ score: 5 }) // no par: ignored
  ]);
  assert.deepEqual(scoringByPar([r]), [
    { par: 3, holes: 2, avgVs: 0.5 },
    { par: 4, holes: 1, avgVs: 2 },
    { par: 5, holes: 1, avgVs: -1 }
  ]);
  assert.deepEqual(scoringByPar([]), []);
});

test('fairwayResults counts marks on par 4s and 5s and finds the most-missed side', () => {
  const marks = ['hit', 'left', 'left', 'left', 'right', 'short', 'hit'];
  const r = round([
    ...marks.map((fairway) => hole({ par: 4, fairway })),
    hole({ par: 3, fairway: 'left' }),
    hole({ par: 5 })
  ]);
  const f = fairwayResults([r]);
  assert.equal(f.total, 7);
  assert.equal(f.hit, 2);
  assert.equal(f.misses, 5);
  assert.equal(f.left, 3); // the par 3 mark is ignored
  assert.equal(f.hitRate, 2 / 7);
  assert.equal(f.mostMissed, 'left');
  assert.equal(f.mostMissedShare, 3 / 5);
});

test('fairwayResults reports no pattern on a tie or with no misses', () => {
  const tie = round([hole({ par: 4, fairway: 'left' }), hole({ par: 4, fairway: 'right' })]);
  assert.equal(fairwayResults([tie]).mostMissed, null);
  const clean = round([hole({ par: 4, fairway: 'hit' })]);
  assert.equal(fairwayResults([clean]).mostMissed, null);
  assert.equal(fairwayResults([]).hitRate, null);
});

test('putting covers every hole with putts entered', () => {
  const r = round([hole({ putts: 1 }), hole({ putts: 2 }), hole({ putts: 3 }), hole({ putts: 0 }), hole({ putts: 4 })]);
  const p = putting([r]);
  assert.equal(p.holes, 5);
  assert.equal(p.perHole, 2);
  assert.equal(p.onePuttRate, 0.2);
  assert.equal(p.threePuttRate, 0.4);
  assert.equal(putting([round()]).perHole, null);
});

test('bests: lowest round and nine, fewest putts; earlier wins ties', () => {
  const a = full((i) => ({ par: 4, score: i < 9 ? 4 : 6, putts: 2 }), { date: '2026-01-01', name: 'A' });
  const b = full((i) => ({ par: 4, score: 5, putts: i < 9 ? 1 : 2 }), { date: '2026-02-01', name: 'B' });
  const c = round(
    Array.from({ length: 9 }, () => hole({ par: 4, score: 4 })),
    { date: '2026-03-01', name: 'C' }
  );
  const best = bests([a, b, c]);
  assert.deepEqual(best.bestRound, { score: 90, vs: 18, date: '2026-01-01', name: 'A' });
  assert.deepEqual(best.bestNine, { score: 36, vs: 0, side: 'Front', date: '2026-01-01', name: 'A' });
  assert.deepEqual(best.fewestPutts, { putts: 27, date: '2026-02-01', name: 'B' });
  assert.deepEqual(bests([]), { bestRound: null, bestNine: null, fewestPutts: null });
});
