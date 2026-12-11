// The saved data format: one place that defines it, creates it, and validates it.
// Used when loading from storage and when importing a backup file.
//
// Rounds data (version 1):
//   { version: 1, currentRoundId: string, rounds: Round[] }   (at least one round)
//   Round: { id: string, name: string, date: 'YYYY-MM-DD', currentHole: 0..17, holes: Hole[18],
//            course: { id, name, source } | null }   (course: where the pars came from, if looked up)
//   Hole:  { par, shanks, putts, score, beers, soju: integer | null,
//            fairway: 'hit' | 'left' | 'right' | 'short' | null,
//            scoringZone, convert: 'pass' | 'fail' | null }
//
// Settings (version 1):
//   { version: 1, autoAdvance: boolean, celebrations: boolean, showDrinks: boolean,
//     theme: 'system' | 'light' | 'dark',
//     lastBackup: { at: ISO string, fingerprint: string } | null }
//
// Backup file (JSON export):
//   { app: 'golf-scorecard', version: 1, exportedAt: ISO string, data, settings, courses? }
//
// Saved courses (version 1), newest first, at most MAX_SAVED_COURSES:
//   { version: 1, courses: Course[] }   (Course: see js/data/course.js)

import { HOLES } from '../domain/rules.js';
import { validateCourse, isCourseId, cleanText, COURSE_SOURCE } from './course.js';

/** @typedef {'hit' | 'left' | 'right' | 'short'} Fairway */
/** @typedef {'pass' | 'fail'} Game */
/**
 * @typedef {object} Hole
 * @property {number | null} par
 * @property {Fairway | null} fairway
 * @property {Game | null} scoringZone
 * @property {Game | null} convert
 * @property {number | null} shanks
 * @property {number | null} beers
 * @property {number | null} soju
 * @property {number | null} putts
 * @property {number | null} score
 */
/**
 * @typedef {object} Round
 * @property {string} id
 * @property {string} name
 * @property {string} date  YYYY-MM-DD
 * @property {number} currentHole  0..17
 * @property {Hole[]} holes  always 18
 * @property {CourseRef | null} course  the looked-up course the pars came from
 */
/**
 * @typedef {object} Data
 * @property {number} version
 * @property {string} currentRoundId
 * @property {Round[]} rounds  at least one
 */
/**
 * @typedef {object} Settings
 * @property {number} version
 * @property {boolean} autoAdvance
 * @property {boolean} showDrinks  show the Drinks row and Beer/Soju card rows
 * @property {boolean} celebrations
 * @property {'system' | 'light' | 'dark'} theme
 * @property {{ at: string, fingerprint: string } | null} lastBackup  when a JSON backup was last saved
 */

export const SCHEMA_VERSION = 1;
export const FAIRWAY_VALUES = ['hit', 'left', 'right', 'short'];
export const GAME_VALUES = ['pass', 'fail'];
/** @type {Array<Settings['theme']>} */
export const THEMES = ['system', 'light', 'dark'];

const today = (now) => new Date(now).toISOString().slice(0, 10);

export const newHole = () => ({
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

/**
 * A unique round id (random, so rounds created in the same millisecond don't collide).
 * randomUUID needs HTTPS or localhost; getRandomValues covers plain-HTTP testing on a LAN.
 */
export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function newRound(now = Date.now(), id = newId()) {
  return {
    id,
    name: '',
    date: today(now),
    currentHole: 0,
    holes: Array.from({ length: HOLES }, newHole),
    course: null
  };
}

export function newData(now = Date.now()) {
  const round = newRound(now);
  return { version: SCHEMA_VERSION, currentRoundId: round.id, rounds: [round] };
}

export const defaultSettings = () => ({
  version: SCHEMA_VERSION,
  autoAdvance: true,
  celebrations: true,
  showDrinks: true,
  theme: 'system',
  lastBackup: null
});

/** Thrown when stored or imported data doesn't match the format. */
export class SchemaError extends Error {}

function fail(path, why) {
  throw new SchemaError(`${path}: ${why}`);
}

function intOrNull(v, path, min, max) {
  if (v === null) return null;
  if (!Number.isInteger(v) || v < min || v > max) fail(path, `expected an integer ${min}-${max} or null`);
  return v;
}

function oneOfOrNull(v, allowed, path) {
  if (v === null) return null;
  if (!allowed.includes(v)) fail(path, `expected one of ${allowed.join(', ')} or null`);
  return v;
}

function validateHole(h, path) {
  if (!h || typeof h !== 'object') fail(path, 'expected an object');
  return {
    par: intOrNull(h.par, `${path}.par`, 1, 9),
    fairway: oneOfOrNull(h.fairway, FAIRWAY_VALUES, `${path}.fairway`),
    scoringZone: oneOfOrNull(h.scoringZone, GAME_VALUES, `${path}.scoringZone`),
    convert: oneOfOrNull(h.convert, GAME_VALUES, `${path}.convert`),
    // Added after launch: holes saved before then have no shanks field.
    shanks: intOrNull(h.shanks ?? null, `${path}.shanks`, 0, 99),
    beers: intOrNull(h.beers ?? null, `${path}.beers`, 0, 99),
    soju: intOrNull(h.soju ?? null, `${path}.soju`, 0, 99),
    putts: intOrNull(h.putts, `${path}.putts`, 0, 99),
    score: intOrNull(h.score, `${path}.score`, 1, 99)
  };
}

/** @typedef {{ id: string, name: string, source: string }} CourseRef */

/**
 * A round's link to a looked-up course. Missing (rounds saved before course lookup) or
 * malformed links become null; they're informational, so they never reject the round.
 * @returns {CourseRef | null}
 */
function validateCourseRef(c) {
  if (!c || typeof c !== 'object' || c.source !== COURSE_SOURCE || !isCourseId(c.id)) return null;
  const name = cleanText(c.name, 80);
  return name ? { id: c.id, name, source: COURSE_SOURCE } : null;
}

function validateRound(r, path) {
  if (!r || typeof r !== 'object') fail(path, 'expected an object');
  if (typeof r.id !== 'string' || !r.id) fail(`${path}.id`, 'expected a non-empty string');
  if (typeof r.name !== 'string') fail(`${path}.name`, 'expected a string');
  if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) fail(`${path}.date`, 'expected YYYY-MM-DD');
  if (!Array.isArray(r.holes) || r.holes.length !== HOLES) fail(`${path}.holes`, `expected ${HOLES} holes`);
  return {
    id: r.id,
    name: r.name,
    date: r.date,
    currentHole: intOrNull(r.currentHole, `${path}.currentHole`, 0, HOLES - 1) ?? 0,
    holes: r.holes.map((h, i) => validateHole(h, `${path}.holes[${i}]`)),
    course: validateCourseRef(r.course)
  };
}

/** Returns a clean copy of rounds data, or throws SchemaError. Unknown fields are dropped. */
export function validateData(d) {
  if (!d || typeof d !== 'object') fail('data', 'expected an object');
  if (d.version !== SCHEMA_VERSION) fail('data.version', `expected ${SCHEMA_VERSION}`);
  if (!Array.isArray(d.rounds) || !d.rounds.length) fail('data.rounds', 'expected at least one round');
  const rounds = d.rounds.map((r, i) => validateRound(r, `data.rounds[${i}]`));
  const ids = new Set(rounds.map((r) => r.id));
  if (ids.size !== rounds.length) fail('data.rounds', 'round ids must be unique');
  const currentRoundId = ids.has(d.currentRoundId) ? d.currentRoundId : rounds[rounds.length - 1].id;
  return { version: SCHEMA_VERSION, currentRoundId, rounds };
}

/** Settings are forgiving: unknown or bad values fall back to defaults. */
export function validateSettings(s) {
  const d = defaultSettings();
  if (!s || typeof s !== 'object') return d;
  return {
    version: SCHEMA_VERSION,
    autoAdvance: typeof s.autoAdvance === 'boolean' ? s.autoAdvance : d.autoAdvance,
    celebrations: typeof s.celebrations === 'boolean' ? s.celebrations : d.celebrations,
    showDrinks: typeof s.showDrinks === 'boolean' ? s.showDrinks : d.showDrinks,
    theme: THEMES.includes(s.theme) ? s.theme : d.theme,
    lastBackup: validLastBackup(s.lastBackup)
  };
}

function validLastBackup(b) {
  if (!b || typeof b !== 'object' || typeof b.at !== 'string' || Number.isNaN(Date.parse(b.at))) return null;
  if (typeof b.fingerprint !== 'string' || b.fingerprint.length > 64) return null;
  return { at: b.at, fingerprint: b.fingerprint };
}

export const MAX_SAVED_COURSES = 50;

export const newCourses = () => ({ version: SCHEMA_VERSION, courses: [] });

/** Saved courses are a cache: bad entries are dropped, duplicates removed, list capped. */
export function validateCourses(s) {
  const list = s && typeof s === 'object' && Array.isArray(s.courses) ? s.courses : [];
  const seen = new Set();
  const courses = [];
  for (const raw of list) {
    const c = validateCourse(raw);
    if (c && !seen.has(c.id)) {
      seen.add(c.id);
      courses.push(c);
    }
    if (courses.length === MAX_SAVED_COURSES) break;
  }
  return { version: SCHEMA_VERSION, courses };
}

/** The list with `course` moved to the front (added if new), capped. */
export function rememberCourse(saved, course) {
  return validateCourses({ courses: [course, ...saved.courses.filter((c) => c.id !== course.id)] });
}

/** @param {{ data: Data, settings: Settings, courses?: { version: number, courses: object[] } }} parts */
export function toBackup({ data, settings, courses = newCourses() }, now = Date.now()) {
  return {
    app: 'golf-scorecard',
    version: SCHEMA_VERSION,
    exportedAt: new Date(now).toISOString(),
    data,
    settings,
    courses
  };
}

/** Parses a backup file's contents. Returns { data, settings, courses } or throws SchemaError. */
export function fromBackup(text) {
  let b;
  try {
    b = JSON.parse(text);
  } catch {
    fail('backup', 'not valid JSON');
  }
  if (!b || b.app !== 'golf-scorecard') fail('backup', 'not a golf-scorecard backup');
  return { data: validateData(b.data), settings: validateSettings(b.settings), courses: validateCourses(b.courses) };
}
