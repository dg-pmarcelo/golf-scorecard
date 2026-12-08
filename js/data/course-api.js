// The only code that talks to OpenGolfAPI (https://opengolfapi.org). Free, no key, ODbL data.
// Every failure becomes a CourseLookupError with a `kind` the UI can turn into a message.
import { courseFromApi, searchResultFromApi, isCourseId, CourseDataError } from './course.js';

export const API_BASE = 'https://api.opengolfapi.org/v1/courses';
export const MIN_QUERY = 3;
export const SEARCH_LIMIT = 10;
const TIMEOUT_MS = 8000;

/** @typedef {'offline' | 'unavailable' | 'rate-limited' | 'not-found' | 'bad-data' | 'aborted'} LookupErrorKind */

export class CourseLookupError extends Error {
  /**
   * @param {LookupErrorKind} kind
   * @param {string} [message]
   */
  constructor(kind, message = kind) {
    super(message);
    this.kind = kind;
  }
}

/**
 * @typedef {object} CallOptions
 * @property {typeof fetch} [fetch]  injectable for tests
 * @property {AbortSignal} [signal]  cancels the call (kind 'aborted')
 * @property {number} [timeoutMs]
 * @property {{ onLine: boolean }} [nav]  to tell offline from a server problem
 */

/** GET a URL and parse JSON, mapping every failure to a CourseLookupError. @param {CallOptions} [opts] */
async function getJson(url, opts = {}) {
  const { fetch: doFetch = globalThis.fetch, signal, timeoutMs = TIMEOUT_MS, nav = globalThis.navigator } = opts;
  if (signal?.aborted) throw new CourseLookupError('aborted');
  // Combine the caller's signal with a timeout (AbortSignal.any isn't in iOS 16).
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    let res;
    try {
      res = await doFetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    } catch {
      if (signal?.aborted) throw new CourseLookupError('aborted');
      if (timedOut) throw new CourseLookupError('unavailable', 'timed out');
      throw new CourseLookupError(nav?.onLine === false ? 'offline' : 'unavailable', 'network error');
    }
    if (res.status === 404) throw new CourseLookupError('not-found');
    if (res.status === 429) throw new CourseLookupError('rate-limited');
    if (!res.ok) throw new CourseLookupError('unavailable', 'HTTP ' + res.status);
    try {
      return await res.json();
    } catch {
      if (signal?.aborted) throw new CourseLookupError('aborted');
      throw new CourseLookupError('bad-data', 'not JSON');
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Search courses by name. Text shorter than MIN_QUERY returns [] without a request.
 * @param {string} text
 * @param {CallOptions} [opts]
 * @returns {Promise<import('./course.js').SearchResult[]>}
 */
export async function searchCourses(text, opts) {
  const q = String(text ?? '').trim();
  if (q.length < MIN_QUERY) return [];
  const url = `${API_BASE}/search?q=${encodeURIComponent(q)}&limit=${SEARCH_LIMIT}`;
  const body = await getJson(url, opts);
  if (!body || !Array.isArray(body.courses)) throw new CourseLookupError('bad-data', 'no courses list');
  const seen = new Set();
  const out = [];
  for (const raw of body.courses) {
    const r = searchResultFromApi(raw);
    if (r && !seen.has(r.id)) {
      seen.add(r.id);
      out.push(r);
    }
    if (out.length === SEARCH_LIMIT) break;
  }
  return out;
}

/**
 * Fetch one course with its scorecard.
 * @param {string} id
 * @param {CallOptions} [opts]
 * @returns {Promise<import('./course.js').Course>}
 */
export async function getCourse(id, opts) {
  if (!isCourseId(id)) throw new CourseLookupError('not-found', 'invalid id');
  const body = await getJson(`${API_BASE}/${id}`, opts);
  try {
    return courseFromApi(body);
  } catch (e) {
    if (e instanceof CourseDataError) throw new CourseLookupError('bad-data', e.message);
    throw e;
  }
}
