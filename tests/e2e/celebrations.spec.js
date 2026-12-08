// Celebrations and auto-advance. Uses Playwright's fake clock so no test waits in real time.
import { test, expect, holeButton as btn, holeTitle, seed, makeRound } from './fixtures.js';

const SETTLE = 1300; // app waits 1200 ms after the last score tap
const AFTER_EFFECT = 2000; // then 1900 ms (effect) or 600 ms (none) before advancing

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
});

async function enterScore(page, par, score) {
  await btn(page, `Par ${par}`).click();
  await btn(page, 'Increase score').click(); // first tap sets the score to par
  for (let s = par; s > score; s--) await btn(page, 'Decrease score').click();
  for (let s = par; s < score; s++) await btn(page, 'Increase score').click();
}

const cases = [
  { name: 'par', par: 4, score: 4, banner: 'Par', fx: '.fx.confetti' },
  { name: 'birdie', par: 4, score: 3, banner: 'Birdie!', fx: '.fx.fly' },
  { name: 'eagle', par: 5, score: 3, banner: 'Eagle!', fx: '.fx.pop' },
  { name: 'albatross', par: 5, score: 2, banner: 'Albatross!', fx: '.fx.pop' },
  { name: 'hole in one', par: 3, score: 1, banner: 'Hole in one!', fx: '.fx.pop' }
];

for (const c of cases) {
  test(`${c.name} plays its effect, then auto-advances`, async ({ page }) => {
    await enterScore(page, c.par, c.score);
    await page.clock.runFor(SETTLE);
    await expect(page.locator('.fx-banner')).toHaveText(c.banner);
    await expect(page.locator(c.fx).first()).toBeAttached();
    await expect(holeTitle(page)).toHaveText('Hole 1');
    await page.clock.runFor(AFTER_EFFECT);
    await expect(holeTitle(page)).toHaveText('Hole 2');
  });
}

test('bogey plays nothing and advances sooner', async ({ page }) => {
  await enterScore(page, 4, 5);
  await page.clock.runFor(SETTLE);
  await expect(page.locator('.fx-banner')).toHaveCount(0);
  await page.clock.runFor(700);
  await expect(holeTitle(page)).toHaveText('Hole 2');
});

test('tapping past par quickly does not celebrate par', async ({ page }) => {
  await btn(page, 'Par 4').click();
  await btn(page, 'Increase score').click();
  await page.clock.runFor(300);
  await btn(page, 'Increase score').click();
  await page.clock.runFor(SETTLE);
  await expect(page.locator('.fx-banner')).toHaveCount(0);
});

test('no auto-advance past hole 18', async ({ page }) => {
  await seed(page, { rounds: [makeRound(1, () => ({}), { hole: 17 })], currentId: '1' });
  await expect(holeTitle(page)).toHaveText('Hole 18');
  await enterScore(page, 4, 5);
  await page.clock.runFor(SETTLE + AFTER_EFFECT);
  await expect(holeTitle(page)).toHaveText('Hole 18');
});

test('celebrations can be turned off in Settings', async ({ page }) => {
  await seed(page, { rounds: [makeRound(1)], currentId: '1', settings: { celebrations: false } });
  await enterScore(page, 4, 4);
  await page.clock.runFor(SETTLE);
  await expect(page.locator('.fx-banner')).toHaveCount(0);
  await page.clock.runFor(700);
  await expect(holeTitle(page)).toHaveText('Hole 2');
});

test.describe('with Reduce Motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('no effect plays', async ({ page }) => {
    await enterScore(page, 4, 3);
    await page.clock.runFor(SETTLE);
    await expect(page.locator('.fx-banner')).toHaveCount(0);
  });
});
