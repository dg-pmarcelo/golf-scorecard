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
