// What the app writes to localStorage, and what JSON backups contain.
import fs from 'node:fs';
import { test, expect, KEYS, seed, makeRound, dataOf, holeButton as btn, openCard, view } from './fixtures.js';

const stored = (page) =>
  page.evaluate(
    (keys) => ({
      data: JSON.parse(localStorage.getItem(keys.data)),
      settings: JSON.parse(localStorage.getItem(keys.settings)),
      keys: Object.keys(localStorage)
    }),
    KEYS
  );

test('entries are saved as typed values under the data key', async ({ page }) => {
  await page.goto('/');
  await btn(page, 'Par 4').click();
  await btn(page, 'Missed short').click();
  await btn(page, 'Scoring Zone passed').click();
  await btn(page, 'Increase putts').click();
  await btn(page, 'Increase score').click();
  const { data } = await stored(page);
  expect(data.version).toBe(1);
  expect(data.rounds).toHaveLength(1);
  expect(data.currentRoundId).toBe(data.rounds[0].id);
  expect(data.rounds[0].holes[0]).toEqual({
    par: 4,
    fairway: 'short',
    scoringZone: 'pass',
    convert: null,
    shanks: null,
    beers: null,
    soju: null,
    putts: 1,
    score: 4
  });
});

test('settings are saved separately from rounds', async ({ page }) => {
  await page.goto('/#settings');
  await view(page, 'settings').locator('select').selectOption('dark');
  const { data, settings, keys } = await stored(page);
  expect(settings).toEqual({
    version: 1,
    autoAdvance: true,
    celebrations: true,
    showDrinks: true,
    theme: 'dark',
    lastBackup: null
  });
  expect(data).toBeNull(); // no round data written just by changing a setting
  expect(keys).toEqual([KEYS.settings]);
});

test('card entries are saved as numbers; zero score counts as blank', async ({ page }) => {
  await page.goto('/');
  await openCard(page);
  await page.locator('input[aria-label="Par hole 2"]').fill('5');
  await page.locator('input[aria-label="Score hole 2"]').fill('0');
  await page.locator('input[aria-label="Putts hole 2"]').fill('0');
  const h = (await stored(page)).data.rounds[0].holes[1];
  expect(h.par).toBe(5);
  expect(h.score).toBeNull();
  expect(h.putts).toBe(0);
});

test('JSON backup holds rounds and settings, and Import restores both', async ({ page }, info) => {
  const round = makeRound(1, (i) => (i === 0 ? { par: 4, score: 3 } : {}), { name: 'Pebble' });
  await seed(page, dataOf([round]), '/#history', { theme: 'dark', autoAdvance: false });
  await page.getByRole('button', { name: 'Export' }).click();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'JSON (backup)' }).click()
  ]);
  const file = info.outputPath('backup.json');
  await dl.saveAs(file);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  expect(backup.app).toBe('golf-scorecard');
  expect(backup.version).toBe(1);
  expect(backup.data.rounds[0].name).toBe('Pebble');
  expect(backup.settings).toMatchObject({ theme: 'dark', autoAdvance: false });

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('#historyList li')).toContainText('Untitled');
  page.once('dialog', (d) => d.accept());
  await page.setInputFiles('#importFile', file);
  await expect(page.locator('#historyList li')).toContainText('Pebble');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const after = await stored(page);
  expect(after.settings.autoAdvance).toBe(false);
});

test('the old prototype storage key is ignored', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('golf-scorecard-v1', JSON.stringify({ rounds: [{ name: 'Old', holes: [] }] }));
  });
  await page.reload();
  await openCard(page);
  await expect(view(page, 'card').locator('#roundName')).toHaveValue('');
});
