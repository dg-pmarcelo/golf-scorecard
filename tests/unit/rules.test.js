import { test } from 'node:test';
import assert from 'node:assert/strict';
import { num, fmtVs, hasFairway, scoringZoneTarget, rowById, ROWS } from '../../js/domain/rules.js';

test('num parses integers and treats blank or junk as 0', () => {
  assert.equal(num('4'), 4);
  assert.equal(num(5), 5);
  assert.equal(num(''), 0);
  assert.equal(num(undefined), 0);
  assert.equal(num('x'), 0);
});

test('fmtVs shows E for even and signs otherwise', () => {
  assert.equal(fmtVs(0), 'E');
  assert.equal(fmtVs(2), '+2');
  assert.equal(fmtVs(-1), '-1');
});

test('only par 4 and 5 holes have a fairway', () => {
  assert.equal(hasFairway('3'), false);
  assert.equal(hasFairway('4'), true);
  assert.equal(hasFairway('5'), true);
  assert.equal(hasFairway(''), false);
});

test('Scoring Zone target is par minus 2, or null without par', () => {
  assert.equal(scoringZoneTarget('5'), 3);
  assert.equal(scoringZoneTarget('4'), 2);
  assert.equal(scoringZoneTarget('3'), 1);
  assert.equal(scoringZoneTarget(''), null);
});

test('rows are in scorecard order and findable by id', () => {
  assert.deepEqual(ROWS.map((r) => r.id), ['par', 'fw', 'g1', 'g2', 'putts', 'score']);
  assert.equal(rowById('g1').label, 'Scoring Zone');
});
