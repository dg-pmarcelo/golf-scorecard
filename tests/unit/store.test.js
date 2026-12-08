import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, requestPersistence, KEYS } from '../../js/data/store.js';
import { newData, defaultSettings } from '../../js/data/schema.js';
import { memoryStorage } from './helpers.js';

const NOW = 1767355200000;

test('empty storage gives a fresh round and default settings', () => {
  const store = createStore(memoryStorage(), () => NOW);
  assert.deepEqual(store.loadData(), newData(NOW));
  assert.deepEqual(store.loadSettings(), defaultSettings());
});

test('data and settings round-trip under separate keys', () => {
  const storage = memoryStorage();
  const store = createStore(storage, () => NOW);
  const data = newData(NOW);
  data.rounds[0].name = 'Pebble';
  data.rounds[0].holes[0].score = 5;
  store.saveData(data);
  store.saveSettings({ ...defaultSettings(), theme: 'dark' });
  assert.deepEqual(storage.keys().sort(), [KEYS.data, KEYS.settings].sort());

  const again = createStore(storage, () => NOW);
  assert.deepEqual(again.loadData(), data);
  assert.equal(again.loadSettings().theme, 'dark');
});

test('unreadable data is kept aside, not overwritten', () => {
  for (const raw of ['{not json', JSON.stringify({ version: 99 })]) {
    const storage = memoryStorage({ [KEYS.data]: raw });
    const store = createStore(storage, () => NOW);
    assert.deepEqual(store.loadData(), newData(NOW));
    assert.equal(storage.getItem(`${KEYS.data}:unreadable:${NOW}`), raw);
  }
});

test('bad settings fall back to defaults', () => {
  const store = createStore(memoryStorage({ [KEYS.settings]: '{oops' }));
  assert.deepEqual(store.loadSettings(), defaultSettings());
});

test('requestPersistence asks once and tolerates missing APIs', async () => {
  let asked = 0;
  const nav = (persisted) => ({ storage: { persisted: async () => persisted, persist: async () => (asked++, true) } });
  assert.equal(await requestPersistence(nav(true)), true);
  assert.equal(asked, 0);
  assert.equal(await requestPersistence(nav(false)), true);
  assert.equal(asked, 1);
  assert.equal(await requestPersistence({}), false);
  assert.equal(await requestPersistence(undefined), false);
  assert.equal(await requestPersistence({ storage: { persisted: async () => { throw new Error('x'); }, persist: async () => true } }), false);
});
