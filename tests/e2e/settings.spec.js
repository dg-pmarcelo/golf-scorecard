// Settings screen and app-wide layout checks.
import { test, expect, view, openCard, openFromCard, holeButton as btn, holeTitle } from './fixtures.js';

const LIGHT_BG = 'rgb(249, 250, 251)';
const DARK_BG = 'rgb(11, 18, 16)';
const bodyBg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const setting = (page, text) => view(page, 'settings').locator('label.setting', { hasText: text });

test('Settings opens from the Card screen and returns to it', async ({ page }) => {
  await page.goto('/');
  await openCard(page);
  await openFromCard(page, 'Settings');
  await page.getByRole('button', { name: '‹ Card' }).click();
  await expect(view(page, 'card')).toBeVisible();
});

test('auto-advance is on by default and can be turned off', async ({ page }) => {
  await page.clock.install();
  await page.goto('/#settings');
  const auto = setting(page, 'Auto-advance').locator('input');
  await expect(auto).toBeChecked();
  await auto.uncheck();
  await page.reload();
  await expect(setting(page, 'Auto-advance').locator('input')).not.toBeChecked();

  await page.goto('/#hole');
  await btn(page, 'Par 4').click();
  await btn(page, 'Increase score').click();
  await page.clock.runFor(4000);
  await expect(holeTitle(page)).toHaveText('Hole 1');
});

for (const scheme of ['light', 'dark']) {
  test.describe(`with the system in ${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test('Appearance follows the system, or forces light or dark', async ({ page }) => {
      await page.goto('/#settings');
      const pick = view(page, 'settings').locator('select');
      await expect(pick).toHaveValue('system');
      expect(await bodyBg(page)).toBe(scheme === 'dark' ? DARK_BG : LIGHT_BG);

      await pick.selectOption('dark');
      expect(await bodyBg(page)).toBe(DARK_BG);
      await expect(page.locator('meta[name=theme-color]').first()).toHaveAttribute('content', '#0b1210');
      await page.reload();
      expect(await bodyBg(page)).toBe(DARK_BG);

      await pick.selectOption('light');
      expect(await bodyBg(page)).toBe(LIGHT_BG);

      await pick.selectOption('system');
      expect(await bodyBg(page)).toBe(scheme === 'dark' ? DARK_BG : LIGHT_BG);
      expect(await page.evaluate(() => document.documentElement.hasAttribute('data-theme'))).toBe(false);
    });
  });
}

for (const name of ['hole', 'card', 'history', 'stats', 'settings']) {
  test(`#${name} opens at the top with no sideways scroll`, async ({ page }) => {
    await page.goto(`/#${name}`);
    await page.reload();
    await expect(view(page, name)).toBeVisible();
    const m = await page.evaluate(() => ({
      y: window.scrollY,
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth
    }));
    expect(m.y).toBe(0);
    expect(m.sw).toBeLessThanOrEqual(m.cw);
  });
}
