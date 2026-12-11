import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvField, toCsv, CSV_HEADER } from '../../js/data/export.js';
import { round, hole } from './helpers.js';

test('csvField quotes commas, quotes and newlines', () => {
  assert.equal(csvField('plain'), 'plain');
  assert.equal(csvField('a,b'), '"a,b"');
  assert.equal(csvField('say "hi"'), '"say ""hi"""');
  assert.equal(csvField('two\nlines'), '"two\nlines"');
  assert.equal(csvField(null), '');
});

test('csvField defuses spreadsheet formulas but keeps negative numbers', () => {
  assert.equal(csvField('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvField('+1+1'), "'+1+1");
  assert.equal(csvField('@cmd'), "'@cmd");
  assert.equal(csvField('-x'), "'-x");
  assert.equal(csvField(-1), '-1');
  assert.equal(csvField('-2'), '-2');
});

test('toCsv writes a header and one row per hole', () => {
  const r = round(
    [
      hole({
        par: 4,
        fairway: 'left',
        scoringZone: 'pass',
        convert: 'fail',
        shanks: 1,
        putts: 2,
        score: 5,
        beers: 1,
        soju: 2
      }),
      hole({ par: 3, fairway: 'hit', scoringZone: 'pass', putts: 1, score: 2 }),
      hole(),
      hole({ fairway: 'short', score: 4 })
    ],
    { name: 'Pebble, North', date: '2026-01-02' }
  );
  const lines = toCsv([r]).split('\r\n');
  assert.equal(lines[0], CSV_HEADER.join(','));
  assert.equal(lines.length, 1 + 18 + 1); // header, holes, trailing newline
  assert.equal(lines[1], '2026-01-02,"Pebble, North",1,4,left,pass,fail,1,2,5,1,1,2');
  assert.equal(lines[2], '2026-01-02,"Pebble, North",2,3,,pass,,,1,2,-1,,'); // par 3: no fairway
  assert.equal(lines[3], '2026-01-02,"Pebble, North",3,,,,,,,,,,');
  assert.equal(lines[4], '2026-01-02,"Pebble, North",4,,short,,,,,4,,,'); // no par: keep fairway, no vs par
  assert.equal(lines[19], '');
});
