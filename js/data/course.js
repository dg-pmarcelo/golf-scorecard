// Our course format, and conversion from OpenGolfAPI responses. Pure functions, no DOM or network.
// API responses are untrusted: everything is checked, trimmed and capped before use.
//
// Course: { id, name, city, state, source: 'opengolfapi', pars: number[] | null }
//   pars has 9 or 18 entries (holes in order), each 3-6, or is null when the course has no
//   usable scorecard.
// SearchResult: { id, name, city, state }

export const COURSE_SOURCE = 'opengolfapi';
export const MIN_PAR = 3;
export const MAX_PAR = 6;

/** @typedef {{ id: string, name: string, city: string, state: string }} SearchResult */
/** @typedef {SearchResult & { source: string, pars: number[] | null }} Course */

/** Thrown when a response can't be turned into a course at all (no id or name). */
export class CourseDataError extends Error {}

const ID_RE = /^[A-Za-z0-9-]{1,100}$/;

/** True for ids safe to put in a URL path. */
export const isCourseId = (id) => typeof id === 'string' && ID_RE.test(id);

/** A display string: whitespace collapsed, control characters removed, length capped. */
export function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  const s = v
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '\u2026' : s;
}

/**
 * Pars from an API scorecard, or null unless it is exactly holes 1..9 or 1..18 with each par 3-6.
 * @param {unknown} scorecard
 * @returns {number[] | null}
 */
export function parsFromScorecard(scorecard) {
  if (!Array.isArray(scorecard) || (scorecard.length !== 9 && scorecard.length !== 18)) return null;
  const byHole = new Map();
  for (const h of scorecard) {
    if (!h || typeof h !== 'object' || !Number.isInteger(h.hole) || byHole.has(h.hole)) return null;
    byHole.set(h.hole, h.par);
  }
  const pars = [];
  for (let n = 1; n <= scorecard.length; n++) {
    const p = byHole.get(n);
    if (!Number.isInteger(p) || p < MIN_PAR || p > MAX_PAR) return null;
    pars.push(p);
  }
  return pars;
}

function identity(raw) {
  if (!raw || typeof raw !== 'object') throw new CourseDataError('not an object');
  if (!isCourseId(raw.id)) throw new CourseDataError('missing or invalid id');
  const name = cleanText(raw.name, 80) || cleanText(raw.course_name, 80);
  if (!name) throw new CourseDataError('missing name');
  return { id: raw.id, name, city: cleanText(raw.city, 40), state: cleanText(raw.state, 20) };
}

/** One search result, or null if it's unusable (skipped rather than failing the search). */
export function searchResultFromApi(raw) {
  try {
    return identity(raw);
  } catch {
    return null;
  }
}

/** A full course from GET /courses/{id}. Throws CourseDataError if there's no id or name. */
export function courseFromApi(raw) {
  return { ...identity(raw), source: COURSE_SOURCE, pars: parsFromScorecard(raw.scorecard) };
}

/** "Name, City, ST" for lists. */
export function courseLabel(c) {
  return [c.name, [c.city, c.state].filter(Boolean).join(', ')].filter(Boolean).join(' \u00b7 ');
}

/**
 * Validates a course saved on the phone (same rules as API data). Returns a clean copy or null.
 * @returns {Course | null}
 */
export function validateCourse(c) {
  if (!c || typeof c !== 'object' || c.source !== COURSE_SOURCE) return null;
  try {
    const base = identity(c);
    const pars =
      Array.isArray(c.pars) &&
      (c.pars.length === 9 || c.pars.length === 18) &&
      c.pars.every((p) => Number.isInteger(p) && p >= MIN_PAR && p <= MAX_PAR)
        ? [...c.pars]
        : null;
    return { ...base, source: COURSE_SOURCE, pars };
  } catch {
    return null;
  }
}
