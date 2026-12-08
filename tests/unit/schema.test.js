import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SCHEMA_VERSION,
  SchemaError,
  newRound,
  newData,
  defaultSettings,
  validateData,
  validateSettings,
  toBackup,
  fromBackup
} from '../../js/data/schema.js';

const NOW = Date.UTC(2026, 0, 2, 12);

test('newRound is 18 blank holes dated today', () => {
  const r = newRound(NOW);
  assert.match(r.id, /^[0-9a-f-]{32,36}$/);
  assert.notEqual(newRound(NOW).id, r.id);
  assert.equal(r.date, '2026-01-02');
  assert.equal(r.currentHole, 0);
  assert.equal(r.holes.length, 18);
  assert.deepEqual(r.holes[0], {
    par: null,
    fairway: null,
    scoringZone: null,
    convert: null,
    shanks: null,
    putts: null,
    score: null
  });
});

test('newData has one open round', () => {
  const d = newData(NOW);
  assert.equal(d.version, SCHEMA_VERSION);
  assert.equal(d.rounds.length, 1);
  assert.equal(d.currentRoundId, d.rounds[0].id);
});

test('validateData accepts its own output and drops unknown fields', () => {
  const d = newData(NOW);
  d.extra = 1;
  d.rounds[0].holes[0] = { ...d.rounds[0].holes[0], par: 4, fairway: 'left', score: 5, junk: true };
  const v = validateData(d);
  assert.equal(v.extra, undefined);
  assert.equal(v.rounds[0].holes[0].junk, undefined);
  assert.equal(v.rounds[0].holes[0].fairway, 'left');
  assert.deepEqual(validateData(v), v);
});

test('validateData repairs a dangling currentRoundId', () => {
  const d = newData(NOW);
  d.currentRoundId = 'gone';
  assert.equal(validateData(d).currentRoundId, d.rounds[0].id);
});

test('validateData rejects malformed data with a path to the problem', () => {
  const bad = (mutate) => {
    const d = newData(NOW);
    mutate(d);
    return () => validateData(d);
  };
  const cases = [
    [bad((d) => (d.version = 2)), /data\.version/],
    [bad((d) => (d.rounds = [])), /data\.rounds/],
    [bad((d) => d.rounds[0].holes.pop()), /holes: expected 18/],
    [bad((d) => (d.rounds[0].holes[3].par = '4')), /holes\[3\]\.par/],
    [bad((d) => (d.rounds[0].holes[0].score = 0)), /score/],
    [bad((d) => (d.rounds[0].holes[0].fairway = 'ok')), /fairway/],
    [bad((d) => (d.rounds[0].holes[0].convert = 'yes')), /convert/],
    [bad((d) => (d.rounds[0].date = 'today')), /date/],
    [bad((d) => d.rounds.push({ ...d.rounds[0] })), /unique/]
  ];
  for (const [fn, msg] of cases) assert.throws(fn, (e) => e instanceof SchemaError && msg.test(e.message));
  assert.throws(() => validateData(null), SchemaError);
});

test('validateSettings fills defaults for missing or bad values', () => {
  assert.deepEqual(validateSettings(undefined), defaultSettings());
  assert.deepEqual(validateSettings({ autoAdvance: false, theme: 'neon', celebrations: 'yes' }), {
    ...defaultSettings(),
    autoAdvance: false
  });
  assert.equal(defaultSettings().autoAdvance, true);
});

test('backup round-trips data and settings', () => {
  const data = newData(NOW);
  const settings = { ...defaultSettings(), theme: 'dark' };
  const text = JSON.stringify(toBackup(data, settings, NOW));
  const back = fromBackup(text);
  assert.deepEqual(back.data, data);
  assert.deepEqual(back.settings, settings);
});

test('fromBackup rejects files that are not backups', () => {
  assert.throws(() => fromBackup('not json'), SchemaError);
  assert.throws(() => fromBackup('{"rounds":[]}'), /not a golf-scorecard backup/);
  assert.throws(() => fromBackup(JSON.stringify({ app: 'golf-scorecard', data: {} })), SchemaError);
});

test('newId falls back when randomUUID is unavailable (plain HTTP)', async () => {
  const { newId } = await import('../../js/data/schema.js');
  const real = globalThis.crypto.randomUUID;
  globalThis.crypto.randomUUID = undefined;
  try {
    const a = newId();
    assert.match(a, /^[0-9a-f]{32}$/);
    assert.notEqual(newId(), a);
  } finally {
    globalThis.crypto.randomUUID = real;
  }
});

test('holes saved before shanks existed load with shanks blank', () => {
  const d = newData(NOW);
  for (const h of d.rounds[0].holes) delete h.shanks;
  d.rounds[0].holes[0].score = 4;
  const v = validateData(d);
  assert.equal(v.rounds[0].holes[0].shanks, null);
  assert.equal(v.rounds[0].holes[0].score, 4);
});

test('shanks must be a whole number from 0', () => {
  const d = newData(NOW);
  d.rounds[0].holes[0].shanks = 0;
  assert.equal(validateData(d).rounds[0].holes[0].shanks, 0);
  d.rounds[0].holes[0].shanks = -1;
  assert.throws(() => validateData(d), /shanks/);
});
