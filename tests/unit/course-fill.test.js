import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsToApply, wouldOverwritePars, lastParsFor, hasPars } from '../../js/domain/course-fill.js';
import { round, hole } from './helpers.js';

const nine = [4, 3, 5, 4, 4, 3, 5, 4, 4];
const eighteen = [...nine, ...nine.map((p) => (p === 3 ? 4 : p))];

test('parsToApply fills 18, 9, or 9 twice; nothing without a scorecard', () => {
  assert.deepEqual(parsToApply({ pars: eighteen }), eighteen);
  assert.deepEqual(parsToApply({ pars: nine }), nine);
  assert.deepEqual(parsToApply({ pars: nine }, { repeatNine: true }), [...nine, ...nine]);
  assert.deepEqual(parsToApply({ pars: eighteen }, { repeatNine: true }), eighteen);
  assert.deepEqual(parsToApply({ pars: null }), []);
});

test('overwrite only counts pars already entered that would change', () => {
  const r = round([hole({ par: 4 }), hole({ par: 3 })]);
  assert.equal(wouldOverwritePars(r, [4, 3, 5]), false); // same values, blank hole 3
  assert.equal(wouldOverwritePars(r, [4, 4]), true);
  assert.equal(wouldOverwritePars(r, [null, 5]), true);
  assert.equal(wouldOverwritePars(round(), eighteen), false);
});

test('lastParsFor finds the newest other round with the same name and some pars', () => {
  const pars = (p) => Array.from({ length: 18 }, () => hole({ par: p }));
  const rounds = [
    round(pars(4), { id: 'a', name: 'Pebble', date: '2026-01-01' }),
    round(pars(5), { id: 'b', name: ' pebble ', date: '2026-02-01' }),
    round([], { id: 'c', name: 'Pebble' }), // no pars
    round(pars(3), { id: 'd', name: 'Muni' }),
    round([], { id: 'cur', name: 'PEBBLE' })
  ];
  const found = lastParsFor(rounds, rounds[4]);
  assert.equal(found.roundId, 'b');
  assert.equal(found.pars[0], 5);
  assert.equal(lastParsFor(rounds, { id: 'x', name: 'Nowhere' }), null);
  assert.equal(lastParsFor(rounds, { id: 'x', name: '  ' }), null);
  assert.equal(lastParsFor([rounds[0]], rounds[0]), null); // not itself
});

test('hasPars checks only the holes being set', () => {
  const r = round([hole({ par: 4 }), hole({ par: 3 })]);
  assert.equal(hasPars(r, [4, 3]), true);
  assert.equal(hasPars(r, [4, null, null]), true);
  assert.equal(hasPars(r, [4, 3, 4]), false);
});
