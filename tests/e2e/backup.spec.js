// Backing up: share sheet on iPhone, download elsewhere, and the reminder on the History page.
import { test, expect, seed, makeRound, dataOf } from './fixtures.js';

const played = (id, holes = 18) =>
  makeRound(id, (i) => (i < holes ? { par: 4, score: 5, putts: 2 } : {}), { name: 'Muni ' + id });

const reminder = (page) => page.locator('#backupReminder');
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

test.describe('on iPhone (share sheet)', () => {
  test.use({ share: 'save' });

  test('JSON backup opens the share sheet with a dated backup file', async ({ page }) => {
    await seed(page, dataOf([played('a')]), '/#history');
    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByRole('button', { name: 'JSON (backup)' }).click();
    await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
    const [file] = await page.evaluate(() => window.__shared);
    expect(file.name).toMatch(/^golf-scorecard-\d{4}-\d{2}-\d{2}\.json$/);
    expect(file.type).toBe('application/json');
    const backup = JSON.parse(file.text);
    expect(backup.app).toBe('golf-scorecard');
    expect(backup.data.rounds[0].name).toBe('Muni a');
  });

  test('CSV export also uses the share sheet', async ({ page }) => {
    await seed(page, dataOf([played('a')]), '/#history');
    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByRole('button', { name: 'CSV' }).click();
    await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
    const [file] = await page.evaluate(() => window.__shared);
    expect(file.name).toMatch(/\.csv$/);
    expect(file.text.replace(/^\ufeff/, '').split('\r\n')[0]).toContain('date,round,hole');
  });

  test('the reminder shows until you back up', async ({ page }) => {
    await seed(page, dataOf([played('a')]), '/#history');
    await expect(reminder(page)).toContainText("You haven't backed up yet.");
    await reminder(page).getByRole('button', { name: 'Back up now' }).click();
    await expect(reminder(page)).toBeHidden();
    await page.reload();
    await expect(reminder(page)).toBeHidden();
    const last = await page.evaluate(() => JSON.parse(localStorage.getItem('golf-scorecard:settings')).lastBackup);
    expect(Date.now() - Date.parse(last.at)).toBeLessThan(60000);
  });
});

test.describe('closing the share sheet', () => {
  test.use({ share: 'cancel' });

  test('does not count as a backup', async ({ page }) => {
    await seed(page, dataOf([played('a')]), '/#history');
    await reminder(page).getByRole('button', { name: 'Back up now' }).click();
    await page.waitForTimeout(200);
    await expect(reminder(page)).toBeVisible();
  });
});

test('no reminder before a round has at least 9 scores', async ({ page }) => {
  await seed(page, dataOf([played('a', 8)]), '/#history');
  await expect(reminder(page)).toBeHidden();
  await seed(page, dataOf([played('a', 9)]), '/#history');
  await expect(reminder(page)).toBeVisible();
});

test('reminds again a week after the last backup, only if rounds changed', async ({ page }) => {
  const data = dataOf([played('a')]);
  // Back up now (download), then pretend that backup was 8 days ago.
  await seed(page, data, '/#history');
  await page.getByRole('button', { name: 'Export' }).click();
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON (backup)' }).click()]);
  await expect(reminder(page)).toBeHidden();
  await page.evaluate((at) => {
    const s = JSON.parse(localStorage.getItem('golf-scorecard:settings'));
    s.lastBackup.at = at;
    localStorage.setItem('golf-scorecard:settings', JSON.stringify(s));
  }, daysAgo(8));
  await page.reload();
  await expect(reminder(page)).toBeHidden(); // nothing changed since

  await page.goto('/#hole');
  await page.getByRole('button', { name: 'Increase putts' }).click();
  await page.goto('/#history');
  await expect(reminder(page)).toContainText('Last backup was 8 days ago');
});
