// The Stats screen.
import { test, expect, view, openCard, openFromCard, seed, makeRound, dataOf } from './fixtures.js';

// Round with par 4s; `scoreFn(i)` per hole. Fairways: holes 0-5 hit, 6-13 left, 14-15 right, 16-17 short.
const FW = (i) => (i < 6 ? 'hit' : i < 14 ? 'left' : i < 16 ? 'right' : 'short');
const played = (id, date, scoreFn, extra = {}) =>
  makeRound(
    id,
    (i) => ({
      par: i % 6 === 0 ? 3 : 4,
      score: scoreFn(i),
      putts: i % 9 === 0 ? 3 : 2,
      fairway: i % 6 === 0 ? null : FW(i),
      scoringZone: i % 2 ? 'pass' : 'fail',
      convert: i < 3 ? 'pass' : 'fail',
      shanks: i === 0 ? 1 : 0
    }),
    { date, name: 'Muni', ...extra }
  );

const section = (page, title) =>
  view(page, 'stats')
    .locator('section')
    .filter({ has: page.locator('h2', { hasText: new RegExp('^' + title) }) });

test('opens from the Card screen and from History, and returns to the Card', async ({ page }) => {
  await page.goto('/');
  await openCard(page);
  await openFromCard(page, 'Stats');
  await page.getByRole('button', { name: '‹ Card' }).click();
  await expect(view(page, 'card')).toBeVisible();

  await seed(page, dataOf([played('a', '2026-01-01', () => 5)]), '/#history');
  await page.getByRole('button', { name: 'All stats ›' }).click();
  await expect(view(page, 'stats')).toBeVisible();
});

test('empty state explains what to enter', async ({ page }) => {
  await page.goto('/#stats');
  const body = view(page, 'stats');
  await expect(body).toContainText('Trends appear once a round has all 18 scores.');
  await expect(body).toContainText('Enter par and score on a few holes to see this.');
  await expect(body).toContainText('Mark fairways on par 4s and 5s');
  await expect(body).toContainText('Enter putts to see your putting.');
  await expect(body).toContainText('Finish nine holes to start your bests.');
});

test('shows trends, scoring by par, fairway misses, putting and bests', async ({ page }) => {
  const a = played('a', '2026-01-01', (i) => (i % 6 === 0 ? 4 : 5)); // 87 (+18) on a par-69 layout
  const b = played('b', '2026-02-01', (i) => (i < 9 ? 4 : 5)); // front 36, back 45: 81 (+12)
  const partial = makeRound('p', (i) => (i < 4 ? { par: 5, score: 4 } : {}), { date: '2026-03-01' });
  await seed(page, dataOf([a, b, partial]), '/#stats');

  const trends = section(page, 'Trends');
  await expect(trends).toContainText('Trends · 2 rounds');
  await expect(trends.locator('.metric', { hasText: 'Score' })).toContainText('81 (+12)');
  await expect(trends.locator('.metric', { hasText: 'Putts' })).toContainText('Average 38');
  await expect(trends.locator('.metric', { hasText: 'Scoring Zone' })).toContainText('50%');
  await expect(trends.locator('.metric', { hasText: 'Shanks' })).toContainText('1');
  await expect(trends.locator('svg')).toHaveCount(6);

  const par = section(page, 'Scoring by par');
  await expect(par).toContainText(/Par 3 · 6 holes\s*\+1\.17/);
  await expect(par).toContainText(/Par 4 · 30 holes\s*\+0\.77/);
  await expect(par).toContainText(/Par 5 · 4 holes\s*-1/);

  const fw = section(page, 'Fairways');
  await expect(fw).toContainText('Fairways · 30 tee shots'); // 15 par 4s with marks per round
  await expect(fw).toContainText(/Left\s*40%/);
  await expect(fw).toContainText('When you miss, 60% of misses go left.');

  const putt = section(page, 'Putting');
  await expect(putt).toContainText('Putting · 36 holes');
  await expect(putt).toContainText(/Per hole\s*2\.1/);
  await expect(putt).toContainText(/3-putts or worse\s*11%/);

  const best = section(page, 'Bests');
  await expect(best).toContainText(/Best round.*2026-02-01.*81 \(\+12\)/);
  await expect(best).toContainText(/Best nine \(Front\).*36 \(\+2\)/);
});

test('fits a phone screen with no sideways scroll', async ({ page }) => {
  await seed(page, dataOf([played('a', '2026-01-01', () => 5), played('b', '2026-01-02', () => 4)]), '/#stats');
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth
  }));
  expect(m.sw).toBeLessThanOrEqual(m.cw);
});

test('fairway bars are drawn to scale and the title is centered', async ({ page }) => {
  const r = makeRound('a', (i) => ({ par: 4, score: 4, fairway: i % 2 ? 'hit' : 'left' }), { date: '2026-01-01' });
  await seed(page, dataOf([r]), '/#stats');
  const fills = section(page, 'Fairways').locator('.meter .fill');
  const [track, hit] = await Promise.all([
    section(page, 'Fairways').locator('.meter').first().boundingBox(),
    fills.first().boundingBox()
  ]);
  expect(hit.height).toBeGreaterThan(4);
  expect(Math.abs(hit.width - track.width / 2)).toBeLessThan(2);
  const center = await view(page, 'stats')
    .locator('h1')
    .evaluate((h) => {
      const r = document.createRange();
      r.selectNodeContents(h);
      const b = r.getBoundingClientRect();
      return (b.left + b.right) / 2;
    });
  expect(Math.abs(center - page.viewportSize().width / 2)).toBeLessThan(2);
});
