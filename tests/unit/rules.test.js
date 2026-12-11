import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  num,
  fmtVs,
  hasFairway,
  showsFairwayRow,
  scoringZoneTarget,
  vsPar,
  rowById,
  nextMark,
  ROWS
} from '../../js/domain/rules.js';

test('num reads stored integers and treats null as 0', () => {
  assert.equal(num(4), 4);
  assert.equal(num(0), 0);
  assert.equal(num(null), 0);
  assert.equal(num(undefined), 0);
});

test('fmtVs shows E for even and signs otherwise', () => {
  assert.equal(fmtVs(0), 'E');
  assert.equal(fmtVs(2), '+2');
  assert.equal(fmtVs(-1), '-1');
});

test('fairways count only on par 4 and 5', () => {
  assert.equal(hasFairway(3), false);
  assert.equal(hasFairway(4), true);
  assert.equal(hasFairway(5), true);
  assert.equal(hasFairway(null), false);
});

test('fairway row hides only on par 3', () => {
  assert.equal(showsFairwayRow(3), false);
  assert.equal(showsFairwayRow(4), true);
  assert.equal(showsFairwayRow(null), true);
});

test('Scoring Zone target is par minus 2, or null without par', () => {
  assert.equal(scoringZoneTarget(5), 3);
  assert.equal(scoringZoneTarget(4), 2);
  assert.equal(scoringZoneTarget(3), 1);
  assert.equal(scoringZoneTarget(null), null);
});

test('vsPar needs both par and score', () => {
  assert.equal(vsPar({ par: 4, score: 5 }), 1);
  assert.equal(vsPar({ par: 4, score: 4 }), 0);
  assert.equal(vsPar({ par: null, score: 4 }), null);
  assert.equal(vsPar({ par: 4, score: null }), null);
});

test('mark cells cycle and wrap back to blank', () => {
  const fw = rowById('fairway');
  const seen = [];
  let v = null;
  for (let i = 0; i < 5; i++) seen.push((v = nextMark(fw, v)));
  assert.deepEqual(seen, ['hit', 'left', 'right', 'short', null]);
  const game = rowById('convert');
  assert.equal(nextMark(game, null), 'pass');
  assert.equal(nextMark(game, 'pass'), 'fail');
  assert.equal(nextMark(game, 'fail'), null);
});

test('rows are in scorecard order', () => {
  assert.deepEqual(
    ROWS.map((r) => r.id),
    ['par', 'fairway', 'scoringZone', 'convert', 'shanks', 'putts', 'score', 'beers', 'soju']
  );
  assert.equal(rowById('scoringZone').label, 'Scoring Zone');
});
