// After one online visit, the app loads and works with no network (service worker cache).
import { test, expect, holeButton as btn, holeTitle } from './fixtures.js';

test.use({ serviceWorkers: 'allow' });

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Wait until the install step has cached the files.
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBeGreaterThan(0);

  await context.setOffline(true);
  await page.reload();
  await expect(holeTitle(page)).toHaveText('Hole 1');
  await btn(page, 'Par 4').click();
  await btn(page, 'Increase score').click();
  await expect(page.locator('.strip')).toHaveText('Through 1: Score 4 (E) · Putts 0');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(249, 250, 251)'); // stylesheet came from cache
});

test('the service worker does not cache course lookups', async ({ page, context }) => {
  // In Playwright's WebKit, routes don't intercept requests from a page a service worker controls,
  // so this would call the real API. The service worker code is the same in every browser.
  test.skip(test.info().project.name === 'webkit', 'request routing unavailable under a service worker');
  // context.route also catches requests made by the service worker itself.
  const apiCalls = [];
  await context.route('https://api.opengolfapi.org/**', (r) => {
    apiCalls.push(r.request().url());
    return r.fulfill({ json: { courses: [] } });
  });
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const cached = await page.evaluate(async () => {
    await fetch('https://api.opengolfapi.org/v1/courses/search?q=abc').catch(() => {});
    await fetch('index.html');
    await new Promise((r) => setTimeout(r, 300));
    const urls = [];
    for (const k of await caches.keys()) for (const req of await (await caches.open(k)).keys()) urls.push(req.url);
    return urls;
  });
  expect(cached.some((u) => u.includes('index.html'))).toBe(true);
  expect(cached.filter((u) => u.includes('opengolfapi'))).toEqual([]);
  expect(apiCalls).toHaveLength(1); // answered by the fake, not the real service
});
