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
      hole({ par: '4', fw: 'left', g1: 'ok', g2: 'no', putts: '2', score: '5' }),
      hole({ par: '3', fw: 'ok', g1: 'ok', putts: '1', score: '2' })
    ],
    { name: 'Pebble, North', date: '2026-01-02' }
  );
  const lines = toCsv([r]).split('\r\n');
  assert.equal(lines[0], CSV_HEADER.join(','));
  assert.equal(lines.length, 1 + 18 + 1); // header, holes, trailing newline
  assert.equal(lines[1], '2026-01-02,"Pebble, North",1,4,left,pass,fail,2,5,1');
  // Par 3: fairway left blank even if marked; vs par -1
  assert.equal(lines[2], '2026-01-02,"Pebble, North",2,3,,pass,,1,2,-1');
  assert.equal(lines[3], '2026-01-02,"Pebble, North",3,,,,,,,');
  assert.equal(lines[19], '');
});

test('toCsv maps every fairway mark', () => {
  const marks = ['ok', 'left', 'right', 'down', 'no'];
  const r = round(marks.map((fw) => hole({ par: '4', fw })));
  const col = toCsv([r]).split('\r\n').slice(1, 6).map((l) => l.split(',')[4]);
  assert.deepEqual(col, ['hit', 'left', 'right', 'short', 'miss']);
});
