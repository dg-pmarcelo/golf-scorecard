// The full scorecard table.
import { test, expect, view, openCard, holeTitle, seed, makeRound } from './fixtures.js';

const cell = (page, row, hole) => page.locator(`button.mark[data-row="${row}"][data-hole="${hole}"]`);
const input = (page, label, hole) => page.locator(`input[aria-label="${label} hole ${hole}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await openCard(page);
});

test('fairway cell cycles blank, hit, left, right, short', async ({ page }) => {
  const c = cell(page, 'fw', 0);
  const seen = [];
  for (let i = 0; i < 5; i++) {
    await c.click();
    seen.push(await c.textContent());
  }
  expect(seen).toEqual(['✓', '←', '→', '↓', '']);
});

test('game cells cycle blank, pass, fail', async ({ page }) => {
  const c = cell(page, 'g2', 0);
  const seen = [];
  for (let i = 0; i < 3; i++) {
    await c.click();
    seen.push(await c.textContent());
  }
  expect(seen).toEqual(['✓', '✗', '']);
});

test('empty Scoring Zone cell hints the target from par', async ({ page }) => {
  await input(page, 'Par', 1).fill('5');
  await input(page, 'Par', 2).fill('4');
  await input(page, 'Par', 3).fill('3');
  await expect(cell(page, 'g1', 0)).toHaveText('3');
  await expect(cell(page, 'g1', 1)).toHaveText('2');
  await expect(cell(page, 'g1', 2)).toHaveText('1');
  await cell(page, 'g1', 0).click();
  await expect(cell(page, 'g1', 0)).toHaveText('✓');
});

test('number cells accept digits only', async ({ page }) => {
  await input(page, 'Score', 1).pressSequentially('a5');
  await expect(input(page, 'Score', 1)).toHaveValue('5');
});

test('Out, In and totals add up; fairways only count par 4 and 5', async ({ page }) => {
  for (const [h, par] of [[1, '5'], [2, '4'], [3, '3']]) await input(page, 'Par', h).fill(par);
  for (const h of [0, 1, 2]) await cell(page, 'fw', h).click();
  await input(page, 'Score', 1).fill('6');
  await input(page, 'Score', 10).fill('5');
  await input(page, 'Putts', 10).fill('2');

  await expect(page.locator('#sum-par-0')).toHaveText('12');
  await expect(page.locator('#sum-fw-0')).toHaveText('2');
  await expect(page.locator('#sum-score-0')).toHaveText('6');
  await expect(page.locator('#sum-score-9')).toHaveText('5');
  await expect(page.locator('#sum-putts-9')).toHaveText('2');

  const totals = page.locator('#totals');
  await expect(totals).toContainText(/Score\s*11 \(\+1\)/);
  await expect(totals).toContainText(/Fairways\s*2 \/ 2/);
  await expect(totals).toContainText(/Putts\s*2/);
});

test('tapping a hole number opens that hole', async ({ page }) => {
  await page.locator('thead th.hn').nth(12).click();
  await expect(view(page, 'hole')).toBeVisible();
  await expect(holeTitle(page)).toHaveText('Hole 13');
});

test('round name lives here and survives a reload', async ({ page }) => {
  await view(page, 'card').locator('input.name').fill('Pebble');
  await page.reload();
  await expect(view(page, 'card').locator('input.name')).toHaveValue('Pebble');
});

test('header: centered title, then History/Settings row, then name', async ({ page }) => {
  const card = view(page, 'card');
  const y = async (sel) => (await card.locator(sel).boundingBox()).y;
  expect(await y('header')).toBeLessThan(await y('.navrow'));
  expect(await y('.navrow')).toBeLessThan(await y('input.name'));

  const center = await card.locator('h1').evaluate((h) => {
    const range = document.createRange();
    range.selectNodeContents(h);
    const b = range.getBoundingClientRect();
    return (b.left + b.right) / 2;
  });
  const width = page.viewportSize().width;
  expect(Math.abs(center - width / 2)).toBeLessThan(2);
});

test('old saved fairway misses still show and clear on tap', async ({ page }) => {
  await seed(page, { rounds: [makeRound(1, (i) => (i === 0 ? { par: '4', fw: 'no' } : {}))], currentId: '1' }, '/#card');
  await expect(cell(page, 'fw', 0)).toHaveText('✗');
  await cell(page, 'fw', 0).click();
  await expect(cell(page, 'fw', 0)).toHaveText('');
});
