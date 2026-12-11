// The hole-by-hole screen (default view).
import { test, expect, holeButton as btn, holeTitle, view, openCard } from './fixtures.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('opens on hole 1 with no round-name field', async ({ page }) => {
  await expect(holeTitle(page)).toHaveText('Hole 1');
  await expect(view(page, 'hole').locator('#roundName')).toHaveCount(0);
  await expect(page.locator('.strip')).toHaveText('No scores yet');
});

test('par buttons select one value and tap again to clear', async ({ page }) => {
  await btn(page, 'Par 4').click();
  await expect(btn(page, 'Par 4')).toHaveAttribute('aria-pressed', 'true');
  await btn(page, 'Par 5').click();
  await expect(btn(page, 'Par 4')).toHaveAttribute('aria-pressed', 'false');
  await expect(btn(page, 'Par 5')).toHaveAttribute('aria-pressed', 'true');
  await btn(page, 'Par 5').click();
  await expect(btn(page, 'Par 5')).toHaveAttribute('aria-pressed', 'false');
  await expect(view(page, 'hole').locator('.panel').first()).not.toContainText('#');
});

test('Scoring Zone hint follows par', async ({ page }) => {
  const hole = view(page, 'hole');
  await expect(hole).toContainText('set par for target');
  for (const [par, target] of [
    [5, 3],
    [4, 2],
    [3, 1]
  ]) {
    await btn(page, `Par ${par}`).click();
    await expect(hole).toContainText(`reach 100 in ${target}`);
  }
});

test('fairway row is hidden on par 3 and returns on par 4 or 5', async ({ page }) => {
  await expect(btn(page, 'Fairway hit')).toHaveCount(1); // shown before par is set
  await btn(page, 'Par 3').click();
  await expect(btn(page, 'Fairway hit')).toHaveCount(0);
  await btn(page, 'Par 4').click();
  await expect(btn(page, 'Fairway hit')).toHaveCount(1);
  await btn(page, 'Par 3').click();
  await expect(btn(page, 'Fairway hit')).toHaveCount(0);
  await btn(page, 'Par 5').click();
  await expect(btn(page, 'Fairway hit')).toHaveCount(1);
});

test('fairway and game choices are exclusive and toggle off', async ({ page }) => {
  await btn(page, 'Missed left').click();
  await expect(btn(page, 'Missed left')).toHaveAttribute('aria-pressed', 'true');
  await btn(page, 'Fairway hit').click();
  await expect(btn(page, 'Missed left')).toHaveAttribute('aria-pressed', 'false');
  await expect(btn(page, 'Fairway hit')).toHaveAttribute('aria-pressed', 'true');
  await btn(page, 'Fairway hit').click();
  await expect(btn(page, 'Fairway hit')).toHaveAttribute('aria-pressed', 'false');

  await btn(page, 'Scoring Zone passed').click();
  await btn(page, 'Scoring Zone failed').click();
  await expect(btn(page, 'Scoring Zone passed')).toHaveAttribute('aria-pressed', 'false');
  await expect(btn(page, 'Scoring Zone failed')).toHaveAttribute('aria-pressed', 'true');
  await btn(page, 'Convert passed').click();
  await expect(btn(page, 'Convert passed')).toHaveAttribute('aria-pressed', 'true');
});

test('score stepper starts at par and shows vs par', async ({ page }) => {
  const scoreVal = view(page, 'hole').locator('.val').nth(2);
  await btn(page, 'Par 4').click();
  await btn(page, 'Increase score').click();
  await expect(scoreVal).toHaveText(/^4\s*E$/);
  await btn(page, 'Increase score').click();
  await expect(scoreVal).toHaveText(/^5\s*\+1$/);
  await btn(page, 'Decrease score').click();
  await btn(page, 'Decrease score').click();
  await expect(scoreVal).toHaveText(/^3\s*-1$/);
});

test('score below 1 clears it; putts can be 0', async ({ page }) => {
  const [putts, score] = [1, 2].map((i) => view(page, 'hole').locator('.val').nth(i));
  await btn(page, 'Decrease score').click();
  await expect(score).toHaveText('–');
  await btn(page, 'Increase score').click(); // no par: starts at 1
  await expect(score).toHaveText('1');
  await btn(page, 'Decrease score').click();
  await expect(score).toHaveText('–');

  await btn(page, 'Decrease putts').click();
  await expect(putts).toHaveText('0');
  await btn(page, 'Increase putts').click();
  await btn(page, 'Increase putts').click();
  await expect(putts).toHaveText('2');
});

test('running strip shows score, vs par and putts', async ({ page }) => {
  await btn(page, 'Par 4').click();
  await btn(page, 'Increase putts').click();
  await btn(page, 'Increase putts').click();
  await btn(page, 'Increase score').click();
  await btn(page, 'Increase score').click();
  await expect(page.locator('.strip')).toHaveText('Through 1: Score 5 (+1) · Putts 2');
});

test('arrows move between holes; Finish on 18 opens the card', async ({ page }) => {
  await expect(btn(page, 'Previous hole')).toBeDisabled();
  await btn(page, 'Next hole').click();
  await expect(holeTitle(page)).toHaveText('Hole 2');
  await btn(page, 'Previous hole').click();
  await expect(holeTitle(page)).toHaveText('Hole 1');
  for (let i = 1; i < 18; i++) await btn(page, 'Next hole').click();
  await expect(holeTitle(page)).toHaveText('Hole 18');
  await expect(btn(page, 'Finish round')).toHaveText('Finish');
  await btn(page, 'Finish round').click();
  await expect(view(page, 'card')).toBeVisible();
});

test('entries and current hole survive a reload', async ({ page }) => {
  await btn(page, 'Next hole').click();
  await btn(page, 'Par 5').click();
  await btn(page, 'Missed right').click();
  await btn(page, 'Increase score').click();
  await page.reload();
  await expect(holeTitle(page)).toHaveText('Hole 2');
  await expect(btn(page, 'Par 5')).toHaveAttribute('aria-pressed', 'true');
  await expect(btn(page, 'Missed right')).toHaveAttribute('aria-pressed', 'true');
  await openCard(page);
  await expect(page.locator('#sum-score-0')).toHaveText('5');
});

test('shanks stepper counts from 0 and shows in the card totals', async ({ page }) => {
  const shanks = view(page, 'hole').locator('.val').nth(0);
  await expect(shanks).toHaveText('–');
  await btn(page, 'Increase shanks').click();
  await btn(page, 'Increase shanks').click();
  await expect(shanks).toHaveText('2');
  await btn(page, 'Decrease shanks').click();
  await btn(page, 'Decrease shanks').click();
  await expect(shanks).toHaveText('0');
  await btn(page, 'Decrease shanks').click();
  await expect(shanks).toHaveText('–');
  await btn(page, 'Increase shanks').click();
  await openCard(page);
  await expect(page.locator('#sum-shanks-0')).toHaveText('1');
  await expect(page.locator('#totals')).toContainText(/Shanks\s*1/);
});

test('the hole screen still fits a phone without scrolling', async ({ page }) => {
  // The arrow bar is pinned to the bottom, so check the page itself doesn't scroll.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeLessThanOrEqual(page.viewportSize().height);
});
