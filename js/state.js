// App state: the loaded rounds data and settings, plus helpers to save them.
// Views read `state` and change it, then call save()/saveSettings().
import { HOLES } from './domain/rules.js';
import { createStore, requestPersistence } from './data/store.js';

const store = createStore();

export const state = {
  data: store.loadData(),
  settings: store.loadSettings()
};

requestPersistence();

export const save = () => store.saveData(state.data);
export const saveSettings = () => store.saveSettings(state.settings);

export const currentRound = () => state.data.rounds.find((r) => r.id === state.data.currentRoundId) || state.data.rounds[0];

export function setCurrentHole(i) {
  currentRound().currentHole = Math.min(HOLES - 1, Math.max(0, i));
  save();
}

/** Replace everything, e.g. after importing a backup. */
export function replaceAll(data, settings) {
  state.data = data;
  state.settings = settings;
  save();
  saveSettings();
}
