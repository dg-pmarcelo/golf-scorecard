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
