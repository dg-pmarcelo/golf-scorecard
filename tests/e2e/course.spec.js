// Course lookup on the Card screen, against a fake OpenGolfAPI built from saved real responses.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, view, openCard, seed, makeRound, dataOf } from './fixtures.js';

const FIX = path.resolve(import.meta.dirname, '../fixtures/opengolfapi');
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(FIX, name), 'utf8'));
const course18 = fixture('course-18.json');
const course9 = fixture('course-9.json');
const courseNone = fixture('course-none.json');
const PEBBLE_PARS = course18.scorecard.map((h) => String(h.par));

/**
 * Serve the fake API. `search` is the search response body (or a status number);
 * courses are looked up by id. Returns the list of requested URLs.
 */
async function fakeApi(page, { search = { courses: [course18, course9, courseNone], total: 3 }, status } = {}) {
  const calls = [];
  await page.route('https://api.opengolfapi.org/**', (route) => {
    const url = route.request().url();
    calls.push(url);
    if (status) return route.fulfill({ status, json: { error: 'nope' } });
    if (url.includes('/search?')) return route.fulfill({ json: search });
    const c = [course18, course9, courseNone].find((x) => url.endsWith('/' + x.id));
    return c ? route.fulfill({ json: c }) : route.fulfill({ status: 404, json: { error: 'Course not found' } });
  });
  return calls;
}

const panel = (page) => page.locator('#coursePanel');
const searchBox = (page) => page.getByRole('searchbox', { name: 'Search courses' });
const result = (page, name) => panel(page).getByRole('button', { name, exact: true });
const par = (page, hole) => page.locator(`input[aria-label="Par hole ${hole}"]`);

async function findCourse(page, text) {
  await panel(page).getByRole('button', { name: 'Find course' }).click();
  await searchBox(page).fill(text);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await openCard(page);
});

test('search, pick an 18-hole course, and the card fills in', async ({ page }) => {
  const calls = await fakeApi(page);
  await findCourse(page, 'pebble');
  await expect(panel(page)).toContainText('Course data: OpenGolfAPI (ODbL)');
  await result(page, course18.name).click();

  await expect(page.locator('#roundName')).toHaveValue(course18.name);
  for (let h = 1; h <= 18; h++) await expect(par(page, h)).toHaveValue(PEBBLE_PARS[h - 1]);
  await expect(page.locator('#sum-par-0')).toHaveText('36');
  await expect(page.locator('#sum-par-9')).toHaveText('36');
  await expect(page.locator('button.mark[data-row="scoringZone"][data-hole="0"]')).toHaveText('2'); // par 4 hint
  await expect(panel(page)).toContainText(`Filled 18 pars from ${course18.name}.`);
  await expect(searchBox(page)).toBeHidden();
  expect(calls.filter((u) => u.includes('/search?'))).toHaveLength(1);
  expect(calls.some((u) => u.endsWith('/' + course18.id))).toBe(true);
});

test('typing quickly sends one search', async ({ page }) => {
  const calls = await fakeApi(page);
  await panel(page).getByRole('button', { name: 'Find course' }).click();
  await searchBox(page).pressSequentially('pebble', { delay: 40 });
  await expect(result(page, course18.name)).toBeVisible();
  expect(calls.filter((u) => u.includes('/search?'))).toHaveLength(1);
});

test('fewer than 3 letters does not search', async ({ page }) => {
  const calls = await fakeApi(page);
  await findCourse(page, 'pe');
  await expect(panel(page)).toContainText('Type at least 3 letters to search.');
  await page.waitForTimeout(500);
  expect(calls).toHaveLength(0);
});

test('no matches says so', async ({ page }) => {
  await fakeApi(page, { search: { courses: [], total: 0 } });
  await findCourse(page, 'zzzx');
  await expect(panel(page)).toContainText('No courses found.');
});

for (const play of [true, false]) {
  test(`9-hole course ${play ? 'played twice fills 18' : 'fills the front 9'}`, async ({ page }) => {
    await fakeApi(page);
    await findCourse(page, 'lees');
    page.once('dialog', (d) => (play ? d.accept() : d.dismiss()));
    await result(page, course9.name).click();
    await expect(page.locator('#roundName')).toHaveValue(course9.name);
    const front = course9.scorecard.map((h) => String(h.par));
    for (let h = 1; h <= 9; h++) await expect(par(page, h)).toHaveValue(front[h - 1]);
    for (let h = 10; h <= 18; h++) await expect(par(page, h)).toHaveValue(play ? front[h - 10] : '');
  });
}

test('a course with no scorecard only sets the name', async ({ page }) => {
  await fakeApi(page);
  await findCourse(page, 'montreal');
  await result(page, courseNone.name).click();
  await expect(page.locator('#roundName')).toHaveValue(courseNone.name);
  await expect(par(page, 1)).toHaveValue('');
  await expect(panel(page)).toContainText('has no hole pars in the course data. Enter them by hand.');
});

test('asks before replacing pars already entered; scores are never touched', async ({ page }) => {
  await fakeApi(page);
  await par(page, 1).fill('3');
  await page.locator('input[aria-label="Score hole 1"]').fill('5');

  await findCourse(page, 'pebble');
  page.once('dialog', (d) => d.dismiss());
  await result(page, course18.name).click();
  await expect(panel(page)).toContainText('Pars left as they were.');
  await expect(par(page, 1)).toHaveValue('3');
  await expect(page.locator('#roundName')).toHaveValue('');

  page.once('dialog', (d) => d.accept());
  await result(page, course18.name).click();
  await expect(par(page, 1)).toHaveValue('4');
  await expect(page.locator('input[aria-label="Score hole 1"]')).toHaveValue('5');
});

test.describe('when the API fails', () => {
  // The browser logs failed requests to the console; that's expected here.
  test.use({ allowedErrors: [/Failed to load resource|net::ERR_|api\.opengolfapi\.org/] });

  test('server errors and the daily limit show plain messages; manual entry still works', async ({ page }) => {
    await fakeApi(page, { status: 500 });
    await findCourse(page, 'pebble');
    await expect(panel(page)).toContainText("Course lookup isn't available right now.");
    await page.unrouteAll();
    await fakeApi(page, { status: 429 });
    await searchBox(page).fill('pebble beach');
    await expect(panel(page)).toContainText('daily limit');
    await par(page, 1).fill('4');
    await expect(page.locator('#sum-par-0')).toHaveText('4');
  });

  test('with the API unreachable, the app keeps working', async ({ page }) => {
    await page.route('https://api.opengolfapi.org/**', (r) => r.abort('connectionrefused'));
    await findCourse(page, 'pebble');
    await expect(panel(page)).toContainText("Course lookup isn't available right now.");
  });

  test('offline: saved courses are listed and still fill the card', async ({ page, context }) => {
    await fakeApi(page);
    await findCourse(page, 'pebble');
    await result(page, course18.name).click();
    await expect(par(page, 1)).toHaveValue('4');

    // New round, then go offline.
    await page.goto('/#history');
    await page.getByRole('button', { name: 'New round' }).click();
    await page.goto('/#card');
    await page.unrouteAll();
    await context.setOffline(true);

    await panel(page).getByRole('button', { name: 'Find course' }).click();
    await expect(panel(page)).toContainText('Saved courses:');
    await searchBox(page).fill('pebble');
    await expect(panel(page)).toContainText('Search needs a connection. Saved courses are listed below.');
    await result(page, course18.name).click();
    for (let h = 1; h <= 18; h++) await expect(par(page, h)).toHaveValue(PEBBLE_PARS[h - 1]);
    await context.setOffline(false);
  });
});

test('offers to copy pars from the last round with the same name', async ({ page }) => {
  const old = makeRound('old', (i) => ({ par: i % 3 === 0 ? 3 : 4 }), { name: 'Muni', date: '2026-01-05' });
  await seed(page, dataOf([old, makeRound('new')]), '/#card');
  const offer = panel(page).getByRole('button', { name: /Copy pars from your last round here/ });
  await expect(offer).toHaveCount(0);
  await page.locator('#roundName').fill('muni');
  await expect(offer).toHaveText('Copy pars from your last round here (2026-01-05)');
  await offer.click();
  await expect(par(page, 1)).toHaveValue('3');
  await expect(par(page, 2)).toHaveValue('4');
  await expect(offer).toHaveCount(0); // pars now match
});

test('the course link and saved course survive a reload', async ({ page }) => {
  await fakeApi(page);
  await findCourse(page, 'pebble');
  await result(page, course18.name).click();
  await expect(par(page, 1)).toHaveValue('4');
  await page.reload();
  const stored = await page.evaluate(() => ({
    data: JSON.parse(localStorage.getItem('golf-scorecard:data')),
    courses: JSON.parse(localStorage.getItem('golf-scorecard:courses'))
  }));
  expect(stored.data.rounds[0].course).toEqual({ id: course18.id, name: course18.name, source: 'opengolfapi' });
  expect(stored.courses.courses.map((c) => c.id)).toEqual([course18.id]);
  await expect(view(page, 'card').locator('#roundName')).toHaveValue(course18.name);
});

test('a course name with HTML is shown as text', async ({ page }) => {
  const evil = { ...course18, id: 'evil-1', name: '<img src=x onerror="window.__pwned=1">' };
  await page.route('https://api.opengolfapi.org/**', (route) =>
    route.fulfill({ json: route.request().url().includes('/search?') ? { courses: [evil] } : evil })
  );
  await findCourse(page, 'evil');
  await expect(panel(page).locator('img')).toHaveCount(0);
  await result(page, evil.name).click();
  await expect(page.locator('#roundName')).toHaveValue(evil.name);
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
});
