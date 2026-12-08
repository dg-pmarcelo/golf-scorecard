import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAppState } from '../../js/app-state.js';
import { createStore, KEYS } from '../../js/data/store.js';
import { memoryStorage } from './helpers.js';

function setup() {
  const storage = memoryStorage();
  const app = createAppState(createStore(storage));
  let renders = 0;
  app.onChange(() => renders++);
  const saved = () => JSON.parse(storage.getItem(KEYS.data));
  return { app, storage, saved, renders: () => renders };
}

test('setHoleField changes the open round, saves, and re-renders', () => {
  const { app, saved, renders } = setup();
  app.actions.setHoleField(2, 'score', 5);
  assert.equal(app.currentRound().holes[2].score, 5);
  assert.equal(saved().rounds[0].holes[2].score, 5);
  assert.equal(renders(), 1);
});

test('render: false saves without re-rendering', () => {
  const { app, saved, renders } = setup();
  app.actions.setHoleField(0, 'par', 4, { render: false });
  app.actions.setRoundName('Pebble');
  assert.equal(saved().rounds[0].holes[0].par, 4);
  assert.equal(saved().rounds[0].name, 'Pebble');
  assert.equal(renders(), 0);
});

test('setCurrentHole clamps to the card', () => {
  const { app } = setup();
  app.actions.setCurrentHole(30);
  assert.equal(app.currentRound().currentHole, 17);
  app.actions.setCurrentHole(-1);
  assert.equal(app.currentRound().currentHole, 0);
});

test('startNewRound opens it; openRound switches back', () => {
  const { app } = setup();
  const first = app.currentRound().id;
  app.actions.setHoleField(0, 'score', 4);
  app.actions.startNewRound();
  assert.equal(app.state.data.rounds.length, 2);
  assert.notEqual(app.currentRound().id, first);
  assert.equal(app.currentRound().holes[0].score, null);
  app.actions.openRound(first);
  assert.equal(app.currentRound().holes[0].score, 4);
});

test('deleteRound never leaves zero rounds and reopens the newest', () => {
  const { app } = setup();
  const only = app.currentRound().id;
  app.actions.deleteRound(only);
  assert.equal(app.state.data.rounds.length, 1);
  assert.notEqual(app.currentRound().id, only);
  assert.equal(app.state.data.currentRoundId, app.state.data.rounds[0].id);
});

test('setSetting saves settings only', () => {
  const { app, storage, renders } = setup();
  app.actions.setSetting('theme', 'dark');
  assert.equal(JSON.parse(storage.getItem(KEYS.settings)).theme, 'dark');
  assert.equal(storage.getItem(KEYS.data), null);
  assert.equal(renders(), 1);
});

test('replaceAll swaps data and settings and saves both', () => {
  const { app, storage } = setup();
  const other = createAppState(createStore(memoryStorage()));
  other.actions.setRoundName('Imported');
  app.actions.replaceAll(other.state.data, { ...other.state.settings, autoAdvance: false });
  assert.equal(app.currentRound().name, 'Imported');
  assert.equal(JSON.parse(storage.getItem(KEYS.settings)).autoAdvance, false);
});

const course = (pars, id = 'pebble-1') => ({
  id,
  name: 'Pebble Beach',
  city: 'Pebble Beach',
  state: 'CA',
  source: 'opengolfapi',
  pars
});

test('applyCourse names and links the round, fills pars, keeps scores, saves the course', () => {
  const { app, storage, saved } = setup();
  app.actions.setHoleField(0, 'score', 5);
  app.actions.applyCourse(course(Array(18).fill(4)));
  const r = saved().rounds[0];
  assert.equal(r.name, 'Pebble Beach');
  assert.deepEqual(r.course, { id: 'pebble-1', name: 'Pebble Beach', source: 'opengolfapi' });
  assert.ok(r.holes.every((h) => h.par === 4));
  assert.equal(r.holes[0].score, 5);
  assert.deepEqual(
    JSON.parse(storage.getItem(KEYS.courses)).courses.map((c) => c.id),
    ['pebble-1']
  );
});

test('applyCourse with a 9-hole course fills the front, or both nines', () => {
  const { app } = setup();
  const nine = [4, 3, 5, 4, 4, 3, 5, 4, 4];
  app.actions.applyCourse(course(nine));
  assert.deepEqual(
    app.currentRound().holes.map((h) => h.par),
    [...nine, ...Array(9).fill(null)]
  );
  app.actions.applyCourse(course(nine), { repeatNine: true });
  assert.deepEqual(
    app.currentRound().holes.map((h) => h.par),
    [...nine, ...nine]
  );
});

test('applyCourse without a scorecard only names the round', () => {
  const { app } = setup();
  app.actions.setHoleField(2, 'par', 5);
  app.actions.applyCourse(course(null));
  assert.equal(app.currentRound().name, 'Pebble Beach');
  assert.equal(app.currentRound().holes[2].par, 5);
  assert.equal(app.state.courses.courses.length, 1);
});

test('copyParsFrom copies entered pars and the course link', () => {
  const { app } = setup();
  app.actions.applyCourse(course(Array(18).fill(5)));
  const first = app.currentRound().id;
  app.actions.startNewRound();
  app.actions.setHoleField(0, 'par', 3);
  app.actions.copyParsFrom(first);
  assert.ok(app.currentRound().holes.every((h) => h.par === 5));
  assert.equal(app.currentRound().course.id, 'pebble-1');
  app.actions.copyParsFrom('missing'); // no-op
});

test('replaceAll also replaces saved courses', () => {
  const { app, storage } = setup();
  app.actions.applyCourse(course(null));
  app.actions.replaceAll(app.state.data, app.state.settings, { version: 1, courses: [] });
  assert.deepEqual(JSON.parse(storage.getItem(KEYS.courses)).courses, []);
});

test('markBackedUp records the time and a fingerprint of the rounds', () => {
  const { app, storage } = setup();
  app.actions.markBackedUp(Date.UTC(2026, 0, 1));
  const s = JSON.parse(storage.getItem(KEYS.settings));
  assert.equal(s.lastBackup.at, '2026-01-01T00:00:00.000Z');
  assert.match(s.lastBackup.fingerprint, /^[0-9a-f]{8}:[0-9a-f]+$/);
});
