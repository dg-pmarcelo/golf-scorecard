import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  courseFromApi,
  searchResultFromApi,
  parsFromScorecard,
  validateCourse,
  cleanText,
  courseLabel,
  isCourseId,
  CourseDataError
} from '../../js/data/course.js';
import { fixture } from './fixtures.js';

test('an 18-hole course keeps its pars in hole order', () => {
  const c = courseFromApi(fixture('course-18.json'));
  assert.equal(c.name, 'Pebble Beach Golf Links');
  assert.equal(c.state, 'CA');
  assert.equal(c.source, 'opengolfapi');
  assert.deepEqual(c.pars, [4, 5, 4, 4, 3, 5, 3, 4, 4, 4, 4, 3, 4, 5, 4, 4, 3, 5]);
});

test('a 9-hole course has 9 pars', () => {
  const c = courseFromApi(fixture('course-9.json'));
  assert.equal(c.pars.length, 9);
  assert.ok(c.pars.every((p) => p >= 3 && p <= 6));
});

test('a course without a scorecard has pars null', () => {
  const c = courseFromApi(fixture('course-none.json'));
  assert.equal(c.name, 'Club de golf municipal de Montréal');
  assert.equal(c.pars, null);
});

test('scorecards must be complete, in range, and 9 or 18 holes', () => {
  const card = (pars) => pars.map((par, i) => ({ hole: i + 1, par }));
  assert.deepEqual(parsFromScorecard(card([4, 3, 5, 4, 4, 3, 5, 4, 4])), [4, 3, 5, 4, 4, 3, 5, 4, 4]);
  assert.equal(parsFromScorecard(card([4, 4, 4])), null); // wrong length
  assert.equal(parsFromScorecard(card(Array(9).fill(2))), null); // par too low
  assert.equal(parsFromScorecard(card([...Array(8).fill(4), 7])), null); // par too high
  assert.equal(parsFromScorecard(card([...Array(8).fill(4), '4'])), null); // not a number
  const shuffled = card(Array.from({ length: 9 }, (_, i) => 3 + (i % 3))).reverse();
  assert.deepEqual(parsFromScorecard(shuffled), [3, 4, 5, 3, 4, 5, 3, 4, 5]); // sorted by hole
  const dup = card(Array(9).fill(4));
  dup[8].hole = 1;
  assert.equal(parsFromScorecard(dup), null); // duplicate hole
  assert.equal(parsFromScorecard('nope'), null);
  assert.equal(parsFromScorecard(undefined), null);
});

test('names are cleaned and capped; HTML stays plain text', () => {
  assert.equal(cleanText('  Pebble \n\t Beach  ', 80), 'Pebble Beach');
  assert.equal(cleanText('<img src=x onerror=alert(1)>', 80), '<img src=x onerror=alert(1)>');
  assert.equal(cleanText('x'.repeat(100), 10).length, 10);
  assert.equal(cleanText(42, 10), '');
  const c = courseFromApi({ id: 'a-1', name: '\u0000Evil\u0007 Course', scorecard: [] });
  assert.equal(c.name, 'Evil Course');
});

test('falls back to course_name; requires an id and a name', () => {
  assert.equal(courseFromApi({ id: 'a1', course_name: 'Backup Name' }).name, 'Backup Name');
  assert.throws(() => courseFromApi({ name: 'No id' }), CourseDataError);
  assert.throws(() => courseFromApi({ id: '../etc', name: 'Bad id' }), CourseDataError);
  assert.throws(() => courseFromApi({ id: 'a1' }), CourseDataError);
  assert.throws(() => courseFromApi(null), CourseDataError);
});

test('bad search results are skipped, not fatal', () => {
  assert.equal(searchResultFromApi({ name: 'no id' }), null);
  assert.deepEqual(searchResultFromApi({ id: 'x1', name: 'Ok', city: 'Town', state: null }), {
    id: 'x1',
    name: 'Ok',
    city: 'Town',
    state: ''
  });
});

test('ids must be safe for a URL path', () => {
  assert.equal(isCourseId('40977ee8-33ee-4195-b6a2-99a4ca83c2bc'), true);
  assert.equal(isCourseId('a/b'), false);
  assert.equal(isCourseId('a?b'), false);
  assert.equal(isCourseId(''), false);
  assert.equal(isCourseId(5), false);
});

test('courseLabel shows name, city and state', () => {
  assert.equal(courseLabel({ name: 'Pebble', city: 'Pebble Beach', state: 'CA' }), 'Pebble · Pebble Beach, CA');
  assert.equal(courseLabel({ name: 'Pines', city: '', state: '' }), 'Pines');
});

test('validateCourse accepts saved courses and rejects tampered ones', () => {
  const good = courseFromApi(fixture('course-18.json'));
  assert.deepEqual(validateCourse(good), good);
  assert.equal(validateCourse({ ...good, source: 'other' }), null);
  assert.equal(validateCourse({ ...good, pars: [9, 9] }).pars, null);
  assert.equal(validateCourse({ ...good, id: '' }), null);
  assert.equal(validateCourse('x'), null);
});
