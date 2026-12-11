// Drinks: beer and soju counters per hole, totals, history, stats, and the setting to hide them.
import { test, expect, view, openCard, holeButton as btn, holeTitle, seed, makeRound, dataOf } from './fixtures.js';

const drinkRow = (page, label) => view(page, 'hole').locator('.drink-panel', { hasText: label });
const count = (page, name) => view(page, 'hole').locator(`[aria-label="${name} this hole"]`);

test('counters log drinks on the current hole and show the round total', async ({ page }) => {
  await page.goto('/');
  await expect(count(page, 'beer')).toHaveText('0');
  await btn(page, 'Increase beer').click();
  await btn(page, 'Increase beer').click();
  await btn(page, 'Increase soju').click();
  await expect(count(page, 'beer')).toHaveText('2');
  await expect(count(page, 'soju')).toHaveText('1');
  await expect(drinkRow(page, 'Beer')).toContainText('Round: 2');
  await expect(drinkRow(page, 'Soju')).toContainText('Round: 1');

  await btn(page, 'Next hole').click();
  await expect(holeTitle(page)).toHaveText('Hole 2');
  await expect(count(page, 'beer')).toHaveText('0'); // per hole
  await btn(page, 'Increase beer').click();
  await expect(drinkRow(page, 'Beer')).toContainText('Round: 3');
  await expect(drinkRow(page, 'Soju')).toContainText('Round: 1');

  await btn(page, 'Decrease beer').click();
  await btn(page, 'Decrease beer').click(); // can't go below 0
  await expect(count(page, 'beer')).toHaveText('0');

  await page.reload();
  await openCard(page);
  await expect(page.locator('#sum-beers-0')).toHaveText('2');
  await expect(page.locator('#sum-soju-0')).toHaveText('1');
  await expect(page.locator('#totals')).toContainText(/Beer\s*2/);
  await expect(page.locator('#totals')).toContainText(/Soju\s*1/);
});

test('the hole screen still fits a phone with the Beer and Soju rows', async ({ page }) => {
  await page.goto('/');
  await expect(drinkRow(page, 'Beer')).toBeVisible();
  await expect(drinkRow(page, 'Soju')).toBeVisible();
  await btn(page, 'Par 4').click(); // fairway row showing too
  // The arrow bar is pinned to the bottom, so check the page itself doesn't scroll.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeLessThanOrEqual(page.viewportSize().height);
});

test('history lists drinks for the round', async ({ page }) => {
  const r = makeRound('a', (i) => ({ par: 4, score: 5, beers: i < 3 ? 1 : null, soju: i === 9 ? 2 : null }), {
    name: 'Muni'
  });
  await seed(page, dataOf([r]), '/#history');
  await expect(page.locator('#historyList li')).toContainText('3 🍺 · 2 🥃');
});

test('stats line drinks up with score', async ({ page }) => {
  // One beer on each of the first 3 holes; +0 while sober... then +1, +2.
  const r = makeRound('a', (i) => ({ par: 4, beers: i < 3 ? 1 : null, score: i < 2 ? 5 : 6 }), { date: '2026-01-01' });
  await seed(page, dataOf([r]), '/#stats');
  const drinks = view(page, 'stats').locator('section', { has: page.locator('h2', { hasText: /^Drinks/ }) });
  await expect(drinks).toContainText('Drinks per round');
  await expect(drinks).toContainText(/1–2 drinks.*2 holes.*\+1 per hole/s);
  await expect(drinks).toContainText(/3\+ drinks.*16 holes.*\+2 per hole/s);
  await expect(drinks).toContainText(/Front drinks\s*3/);
  await expect(drinks).toContainText(/Back score\s*\+18/);
});

test('stats explain drinks before any are logged', async ({ page }) => {
  await page.goto('/#stats');
  await expect(view(page, 'stats')).toContainText('Log beers and soju on the hole screen');
});

test('turning drinks off hides them everywhere and keeps the data', async ({ page }) => {
  await page.goto('/');
  await btn(page, 'Increase beer').click();
  await page.goto('/#settings');
  await view(page, 'settings').locator('label.setting', { hasText: 'Track drinks' }).locator('input').uncheck();

  await page.goto('/#hole');
  await expect(view(page, 'hole').locator('.drink-panel')).toHaveCount(0);
  await page.goto('/#card');
  await expect(page.locator('#sum-beers-0')).toHaveCount(0);
  await expect(page.locator('#totals')).not.toContainText('Beer');
  await page.goto('/#stats');
  await expect(view(page, 'stats')).not.toContainText('Drinks');

  await page.goto('/#settings');
  await view(page, 'settings').locator('label.setting', { hasText: 'Track drinks' }).locator('input').check();
  await page.goto('/#hole');
  await expect(count(page, 'beer')).toHaveText('1');
});
