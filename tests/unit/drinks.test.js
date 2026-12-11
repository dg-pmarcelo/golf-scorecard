import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drinkInsights } from '../../js/domain/insights.js';
import { summary, total } from '../../js/domain/stats.js';
import { rowById } from '../../js/domain/rules.js';
import { round, hole } from './helpers.js';

const full = (fn, extra = {}) =>
  round(
    Array.from({ length: 18 }, (_, i) => hole(fn(i))),
    extra
  );

test('summary and totals count beers and soju', () => {
  const r = round([hole({ beers: 1 }), hole({ beers: 2, soju: 1 }), hole({ soju: 0 })]);
  const s = summary(r);
  assert.equal(s.beers, 3);
  assert.equal(s.soju, 1);
  assert.equal(total(r, rowById('beers')), 3);
  assert.equal(rowById('soju').drink, true);
});

test('nothing logged: any is false and buckets hold every scored hole at 0 drinks', () => {
  const r = full(() => ({ par: 4, score: 5 }));
  const d = drinkInsights([r]);
  assert.equal(d.any, false);
  assert.deepEqual(
    d.byDrinks.map((b) => b.holes),
    [18, 0, 0]
  );
  assert.equal(d.byDrinks[1].avgVs, null);
});

test('holes are bucketed by drinks so far that round, counting the hole itself', () => {
  // Beer on holes 1, 4 and 7: so far = 1,1,1,2,2,2,3,... Score +0 sober, +1 at 1-2, +2 at 3+.
  const r = full((i) => ({ par: 4, beers: i % 3 === 0 && i < 7 ? 1 : null, score: i < 6 ? 5 : 6 }));
  const d = drinkInsights([r]);
  assert.equal(d.any, true);
  assert.deepEqual(
    d.byDrinks.map((b) => [b.holes, b.avgVs]),
    [
      [0, null],
      [6, 1],
      [12, 2]
    ]
  );
});

test('drinks reset each round', () => {
  const a = full((i) => ({ par: 4, score: 4, soju: i === 0 ? 3 : null }));
  const b = full(() => ({ par: 4, score: 4 }));
  assert.deepEqual(
    drinkInsights([a, b]).byDrinks.map((x) => x.holes),
    [18, 0, 18]
  );
});

test('per round totals and front vs back nine', () => {
  const r = full(
    (i) => ({ par: 4, score: i < 9 ? 4 : 5, beers: i === 2 ? 1 : i >= 9 ? 1 : null, soju: i === 12 ? 2 : null }),
    {
      id: 'r',
      date: '2026-01-01'
    }
  );
  const d = drinkInsights([r, round([hole({ par: 4, score: 4, beers: 5 })])]);
  assert.deepEqual(d.perRound, [{ id: 'r', date: '2026-01-01', beers: 10, soju: 2, total: 12 }]);
  assert.deepEqual(d.nines, { rounds: 1, front: { drinks: 1, vs: 0 }, back: { drinks: 11, vs: 9 } });
});

test('nines is null without a completed round that has every par', () => {
  assert.equal(drinkInsights([full(() => ({ score: 4 }))]).nines, null);
});
