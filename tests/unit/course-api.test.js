import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchCourses, getCourse, CourseLookupError, API_BASE, SEARCH_LIMIT } from '../../js/data/course-api.js';
import { fixture, fakeFetch } from './fixtures.js';

const online = { onLine: true };
const offline = { onLine: false };
const kind = (k) => (e) => e instanceof CourseLookupError && e.kind === k;

test('search encodes the text and asks for a limited list', async () => {
  const fetch = fakeFetch({ '/search?': { body: fixture('search-pebble.json') } });
  const r = await searchCourses('  pebble & beach ', { fetch, nav: online });
  assert.equal(fetch.calls[0], `${API_BASE}/search?q=pebble%20%26%20beach&limit=${SEARCH_LIMIT}`);
  assert.equal(r.length, 1);
  assert.deepEqual(Object.keys(r[0]).sort(), ['city', 'id', 'name', 'state']);
});

test('search returns up to the limit, skipping duplicates and bad entries', async () => {
  const many = fixture('search-pine.json');
  many.courses.push(many.courses[0], { name: 'no id' });
  const fetch = fakeFetch({ '/search?': { body: many } });
  const r = await searchCourses('pine', { fetch });
  assert.equal(r.length, SEARCH_LIMIT);
  assert.equal(new Set(r.map((c) => c.id)).size, r.length);
});

test('short text returns [] without a request', async () => {
  const fetch = fakeFetch({});
  assert.deepEqual(await searchCourses('pe', { fetch }), []);
  assert.deepEqual(await searchCourses('', { fetch }), []);
  assert.equal(fetch.calls.length, 0);
});

test('no matches is an empty list', async () => {
  const fetch = fakeFetch({ '/search?': { body: fixture('search-empty.json') } });
  assert.deepEqual(await searchCourses('zzzx', { fetch }), []);
});

test('getCourse returns a validated course', async () => {
  const fetch = fakeFetch({ '/40977ee8': { body: fixture('course-18.json') } });
  const c = await getCourse('40977ee8-33ee-4195-b6a2-99a4ca83c2bc', { fetch });
  assert.equal(c.pars.length, 18);
  assert.equal(fetch.calls[0], `${API_BASE}/40977ee8-33ee-4195-b6a2-99a4ca83c2bc`);
});

test('getCourse refuses ids that are not safe for a URL', async () => {
  const fetch = fakeFetch({});
  await assert.rejects(getCourse('../search?q=x', { fetch }), kind('not-found'));
  assert.equal(fetch.calls.length, 0);
});

test('HTTP and network failures map to error kinds', async () => {
  const cases = [
    [{ status: 404, body: fixture('not-found.json') }, online, 'not-found'],
    [{ status: 429, body: {} }, online, 'rate-limited'],
    [{ status: 503, body: {} }, online, 'unavailable'],
    [{ status: 200, body: 'not json' }, online, 'bad-data'],
    [{ status: 200, body: { nope: 1 } }, online, 'bad-data'],
    [new TypeError('Failed to fetch'), online, 'unavailable'],
    [new TypeError('Failed to fetch'), offline, 'offline']
  ];
  for (const [spec, nav, k] of cases) {
    const fetch = fakeFetch({ '/search?': spec });
    await assert.rejects(searchCourses('pebble', { fetch, nav }), kind(k), k);
  }
});

test('a course response without id or name is bad data', async () => {
  const fetch = fakeFetch({ '/abc': { body: { scorecard: [] } } });
  await assert.rejects(getCourse('abc', { fetch }), kind('bad-data'));
});

test('a slow server times out as unavailable', async () => {
  const fetch = fakeFetch({
    '/search?': (_url, init) =>
      new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))))
  });
  await assert.rejects(searchCourses('pebble', { fetch, timeoutMs: 20, nav: online }), kind('unavailable'));
});

test('the caller can cancel a search', async () => {
  const ctrl = new AbortController();
  const fetch = fakeFetch({
    '/search?': (_url, init) =>
      new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))))
  });
  const p = searchCourses('pebble', { fetch, signal: ctrl.signal });
  ctrl.abort();
  await assert.rejects(p, kind('aborted'));
  const already = new AbortController();
  already.abort();
  await assert.rejects(searchCourses('pebble', { fetch, signal: already.signal }), kind('aborted'));
});
