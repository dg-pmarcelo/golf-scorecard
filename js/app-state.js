// App state and the only ways to change it (factory; js/state.js creates the app's instance).
//
// Update flow: views read `state` and call `actions.*`. Each action changes state, saves it,
// and notifies listeners (main.js re-renders the current screen). Views never save or
// mutate state themselves. Pass { render: false } when the caller handles display itself:
// while typing in a field that must keep focus, or right before navigating to another screen.
import { HOLES } from './domain/rules.js';
import { newRound, rememberCourse } from './data/schema.js';
import { parsToApply } from './domain/course-fill.js';
import { fingerprint } from './domain/backup.js';

/** @typedef {import('./data/schema.js').Data} Data */
/** @typedef {import('./data/schema.js').Settings} Settings */
/** @typedef {import('./data/schema.js').Round} Round */
/** @typedef {import('./data/schema.js').Hole} Hole */
/** @typedef {import('./data/course.js').Course} Course */
/** @typedef {{ version: number, courses: Course[] }} SavedCourses */
/** @typedef {{ render?: boolean }} CommitOptions */

/**
 * @param {ReturnType<typeof import('./data/store.js').createStore>} store
 */
export function createAppState(store) {
  /** @type {{ data: Data, settings: Settings, courses: SavedCourses }} */
  const state = {
    data: store.loadData(),
    settings: store.loadSettings(),
    courses: store.loadCourses()
  };

  /** @type {Array<() => void>} */
  const listeners = [];

  /** Call `fn` after every change that should re-render. */
  const onChange = (fn) => listeners.push(fn);

  /** @param {{ data?: boolean, settings?: boolean, courses?: boolean } & CommitOptions} what */
  function commit({ data = false, settings = false, courses = false, render = true }) {
    if (data) store.saveData(state.data);
    if (settings) store.saveSettings(state.settings);
    if (courses) store.saveCourses(state.courses);
    if (render) listeners.forEach((fn) => fn());
  }

  /** @returns {Round} */
  const currentRound = () => state.data.rounds.find((r) => r.id === state.data.currentRoundId) || state.data.rounds[0];

  const actions = {
    /**
     * Set one field on a hole of the open round.
     * @template {keyof Hole} K
     * @param {number} index  0-based hole number
     * @param {K} field
     * @param {Hole[K]} value
     * @param {CommitOptions} [opts]
     */
    setHoleField(index, field, value, opts = {}) {
      currentRound().holes[index][field] = value;
      commit({ data: true, ...opts });
    },

    /** @param {number} index  0-based hole number, clamped to 0..17 */
    setCurrentHole(index, opts = {}) {
      currentRound().currentHole = Math.min(HOLES - 1, Math.max(0, index));
      commit({ data: true, ...opts });
    },

    /** Typing in the name field: saves without re-rendering, so the field keeps focus. */
    setRoundName(name) {
      currentRound().name = name;
      commit({ data: true, render: false });
    },

    openRound(id, opts = {}) {
      state.data.currentRoundId = id;
      commit({ data: true, ...opts });
    },

    startNewRound(opts = {}) {
      const r = newRound();
      state.data.rounds.push(r);
      state.data.currentRoundId = r.id;
      commit({ data: true, ...opts });
    },

    /** Delete a round. Opens the newest remaining one if it was open; never leaves zero rounds. */
    deleteRound(id) {
      const d = state.data;
      d.rounds = d.rounds.filter((r) => r.id !== id);
      if (!d.rounds.length) d.rounds.push(newRound());
      if (!d.rounds.some((r) => r.id === d.currentRoundId)) d.currentRoundId = d.rounds[d.rounds.length - 1].id;
      commit({ data: true });
    },

    /**
     * @template {keyof Settings} K
     * @param {K} key
     * @param {Settings[K]} value
     */
    setSetting(key, value) {
      state.settings[key] = value;
      commit({ settings: true });
    },

    /**
     * Use a looked-up course for the open round: name it, link it, fill its pars, and save the
     * course for offline use. Scores and marks are untouched. With no scorecard only the name changes.
     * @param {Course} course
     * @param {{ repeatNine?: boolean }} [opts]  9-hole course played twice
     */
    applyCourse(course, opts = {}) {
      const round = currentRound();
      round.name = course.name;
      round.course = { id: course.id, name: course.name, source: course.source };
      parsToApply(course, opts).forEach((par, i) => (round.holes[i].par = par));
      state.courses = rememberCourse(state.courses, course);
      commit({ data: true, courses: true });
    },

    /** Copy the pars entered on another round (where it has one) into the open round. */
    copyParsFrom(roundId) {
      const from = state.data.rounds.find((r) => r.id === roundId);
      if (!from) return;
      const round = currentRound();
      from.holes.forEach((h, i) => {
        if (h.par !== null) round.holes[i].par = h.par;
      });
      if (!round.course && from.course) round.course = { ...from.course };
      commit({ data: true });
    },

    /** Record that a JSON backup was just saved (drives the backup reminder). */
    markBackedUp(now = Date.now()) {
      state.settings.lastBackup = { at: new Date(now).toISOString(), fingerprint: fingerprint(state.data) };
      commit({ settings: true });
    },

    /** Replace everything with an imported backup. */
    replaceAll(data, settings, courses = state.courses) {
      state.data = data;
      state.settings = settings;
      state.courses = courses;
      commit({ data: true, settings: true, courses: true });
    }
  };

  return { state, actions, onChange, currentRound };
}
