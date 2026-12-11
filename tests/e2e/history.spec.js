// History page: round list, stats, export and import.
import fs from 'node:fs';
import { test, expect, seed, makeRound, dataOf, holeTitle } from './fixtures.js';

const completed = (id, score, extra = {}) =>
  makeRound(
    id,
    (i) => ({ par: 4, score, putts: 2, fairway: i % 2 ? 'hit' : 'left', scoringZone: 'pass', convert: 'fail' }),
    {
      name: 'Pebble',
      ...extra
    }
  );

test('lists rounds newest first with a summary line', async ({ page }) => {
  const partial = makeRound(
    2,
    (i) => (i < 2 ? { par: 4, score: 5, putts: 2, fairway: 'hit', scoringZone: 'pass', convert: 'pass' } : {}),
    {
      name: 'Muni'
    }
  );
  await seed(page, dataOf([completed(1, 5), partial]), '/#history');
  const items = page.locator('#historyList li');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText('Muni • open');
  await expect(items.nth(0)).toContainText(
    'Through 2 · Score 10 (+2) · Putts 4 · FW 2/2 · Zone 2 · Convert 2 · Shanks 0'
  );
  await expect(items.nth(0).getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(items.nth(1)).toContainText('Score 90 (+18)');
  await expect(items.nth(1).getByRole('button', { name: 'Open' })).toBeVisible();
});

test('stats wait for a completed round', async ({ page }) => {
  await page.goto('/#history');
  await expect(page.locator('#historyStats')).toHaveText('Stats appear once a round has all 18 scores.');
});

test('stats average completed rounds and chart the trend', async ({ page }) => {
  await seed(page, dataOf([completed(1, 5), completed(2, 4)]), '/#history');
  const stats = page.locator('#historyStats');
  await expect(stats).toContainText(/Rounds\s*2/);
  await expect(stats).toContainText(/Avg score\s*81 \(\+9\)/);
  await expect(stats).toContainText(/Avg putts\s*36/);
  await expect(stats).toContainText(/Avg shanks\s*0/);
  await expect(stats).toContainText(/Fairways\s*50%/);
  await expect(stats).toContainText(/Scoring Zone\s*100%/);
  await expect(stats).toContainText(/Convert\s*0%/);
  await expect(stats.locator('svg circle')).toHaveCount(2);
});

test('Open switches rounds; New round starts on hole 1', async ({ page }) => {
  await seed(page, dataOf([completed(1, 5, { currentHole: 4 }), makeRound(2)]), '/#history');
  await page.locator('#historyList li', { hasText: 'Pebble' }).getByRole('button', { name: 'Open' }).click();
  await expect(holeTitle(page)).toHaveText('Hole 5');

  await page.goto('/#history');
  await page.getByRole('button', { name: 'New round' }).click();
  await expect(holeTitle(page)).toHaveText('Hole 1');
  await expect(page.locator('.strip')).toHaveText('No scores yet');
  await page.goto('/#history');
  await expect(page.locator('#historyList li')).toHaveCount(3);
});

test('Delete asks first, and the list never goes empty', async ({ page }) => {
  await seed(page, dataOf([completed(1, 5)]), '/#history');
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('#historyList li')).toContainText('Pebble');

  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('#historyList li')).toHaveCount(1);
  await expect(page.locator('#historyList li')).toContainText('Untitled');
});

test.describe('export and import', () => {
  test.beforeEach(async ({ page }) => {
    await seed(page, dataOf([completed(1, 5, { name: 'North, "Old"' })]), '/#history', { theme: 'dark' });
  });

  test('Export opens a menu with CSV first; Cancel closes it', async ({ page }) => {
    const menu = page.locator('#exportMenu');
    await expect(menu).toBeHidden();
    await page.getByRole('button', { name: 'Export' }).click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button').first()).toHaveText('CSV');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(menu).toBeHidden();
  });

  test('CSV export has one row per hole', async ({ page }, info) => {
    await page.getByRole('button', { name: 'Export' }).click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]);
    expect(dl.suggestedFilename()).toMatch(/^golf-scorecard-\d{4}-\d{2}-\d{2}\.csv$/);
    const file = info.outputPath('x.csv');
    await dl.saveAs(file);
    const lines = fs
      .readFileSync(file, 'utf8')
      .replace(/^\ufeff/, '')
      .split('\r\n');
    expect(lines[0]).toBe('date,round,hole,par,fairway,scoring_zone,convert,shanks,putts,score,vs_par,beers,soju');
    expect(lines).toHaveLength(20);
    expect(lines[1]).toBe('2026-01-01,"North, ""Old""",1,4,left,pass,fail,,2,5,1,,');
    await expect(page.locator('#exportMenu')).toBeHidden();
  });

  test('JSON export imports back, replacing current data', async ({ page }, info) => {
    await page.getByRole('button', { name: 'Export' }).click();
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'JSON (backup)' }).click()
    ]);
    const file = info.outputPath('x.json');
    await dl.saveAs(file);

    await page.getByRole('button', { name: 'New round' }).click();
    await page.goto('/#history');
    await expect(page.locator('#historyList li')).toHaveCount(2);

    page.once('dialog', (d) => d.accept());
    await page.setInputFiles('#importFile', file);
    await expect(page.locator('#historyList li')).toHaveCount(1);
    await expect(page.locator('#historyList li')).toContainText('North, "Old"');
  });

  test('a file that is not an export is rejected', async ({ page }, info) => {
    const file = info.outputPath('bad.json');
    fs.writeFileSync(file, JSON.stringify({ rounds: [{ holes: [] }] }));
    const dialog = page.waitForEvent('dialog');
    await page.setInputFiles('#importFile', file);
    const d = await dialog;
    expect(d.message()).toContain('not a valid scorecard backup');
    await d.accept();
    await expect(page.locator('#historyList li')).toHaveCount(1);
  });
});
