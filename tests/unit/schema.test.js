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
    beers: null,
    soju: null,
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
  const text = JSON.stringify(toBackup({ data, settings }, NOW));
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

const savedCourse = (id, extra = {}) => ({
  id,
  name: 'Course ' + id,
  city: '',
  state: 'CA',
  source: 'opengolfapi',
  pars: Array(18).fill(4),
  ...extra
});

test('new rounds have no course; rounds saved before course lookup load with course null', () => {
  assert.equal(newRound(NOW).course, null);
  const d = newData(NOW);
  delete d.rounds[0].course;
  assert.equal(validateData(d).rounds[0].course, null);
});

test('a round keeps a valid course link and drops a malformed one', () => {
  const d = newData(NOW);
  d.rounds[0].course = { id: 'abc-1', name: ' Pebble ', source: 'opengolfapi', extra: 1 };
  assert.deepEqual(validateData(d).rounds[0].course, { id: 'abc-1', name: 'Pebble', source: 'opengolfapi' });
  for (const bad of [
    { id: 'a/b', name: 'x', source: 'opengolfapi' },
    { id: 'a', name: '', source: 'opengolfapi' },
    { id: 'a', name: 'x', source: 'other' },
    'x'
  ]) {
    d.rounds[0].course = bad;
    assert.equal(validateData(d).rounds[0].course, null);
  }
});

test('saved courses drop bad entries and duplicates, and cap the list', async () => {
  const { validateCourses, MAX_SAVED_COURSES } = await import('../../js/data/schema.js');
  const v = validateCourses({ courses: [savedCourse('a'), savedCourse('a'), { junk: true }, savedCourse('b')] });
  assert.deepEqual(
    v.courses.map((c) => c.id),
    ['a', 'b']
  );
  const many = validateCourses({ courses: Array.from({ length: 60 }, (_, i) => savedCourse('c' + i)) });
  assert.equal(many.courses.length, MAX_SAVED_COURSES);
  assert.deepEqual(validateCourses(undefined).courses, []);
});

test('rememberCourse moves a course to the front', async () => {
  const { rememberCourse, newCourses } = await import('../../js/data/schema.js');
  let s = newCourses();
  s = rememberCourse(s, savedCourse('a'));
  s = rememberCourse(s, savedCourse('b'));
  s = rememberCourse(s, savedCourse('a', { name: 'Renamed' }));
  assert.deepEqual(
    s.courses.map((c) => c.id),
    ['a', 'b']
  );
  assert.equal(s.courses[0].name, 'Renamed');
});

test('backups carry saved courses; older backups without them still import', async () => {
  const { newCourses, rememberCourse } = await import('../../js/data/schema.js');
  const data = newData(NOW);
  const courses = rememberCourse(newCourses(), savedCourse('a'));
  const back = fromBackup(JSON.stringify(toBackup({ data, settings: defaultSettings(), courses }, NOW)));
  assert.deepEqual(back.courses, courses);
  const old = toBackup({ data, settings: defaultSettings() }, NOW);
  delete old.courses;
  assert.deepEqual(fromBackup(JSON.stringify(old)).courses.courses, []);
});

test('lastBackup is kept when valid and dropped when malformed', () => {
  const good = { at: '2026-12-01T10:00:00.000Z', fingerprint: 'abc:1' };
  assert.deepEqual(validateSettings({ lastBackup: good }).lastBackup, good);
  for (const bad of [
    { at: 'yesterday', fingerprint: 'x' },
    { at: good.at },
    { at: good.at, fingerprint: 'x'.repeat(65) },
    'x'
  ]) {
    assert.equal(validateSettings({ lastBackup: bad }).lastBackup, null);
  }
  assert.equal(defaultSettings().lastBackup, null);
});

test('holes saved before drinks existed load with drinks blank; showDrinks defaults on', () => {
  const d = newData(NOW);
  for (const h of d.rounds[0].holes) {
    delete h.beers;
    delete h.soju;
  }
  const v = validateData(d);
  assert.equal(v.rounds[0].holes[0].beers, null);
  assert.equal(v.rounds[0].holes[0].soju, null);
  assert.equal(defaultSettings().showDrinks, true);
  assert.equal(validateSettings({ showDrinks: false }).showDrinks, false);
  d.rounds[0].holes[0].soju = -1;
  assert.throws(() => validateData(d), /soju/);
});
