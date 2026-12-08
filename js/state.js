// The app's single state instance, backed by localStorage. See js/app-state.js for the update flow.
import { createAppState } from './app-state.js';
import { createStore, requestPersistence } from './data/store.js';

export const { state, actions, onChange, currentRound } = createAppState(createStore());

requestPersistence();
