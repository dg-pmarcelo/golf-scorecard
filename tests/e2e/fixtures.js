// Shared Playwright helpers. Every test fails if the page throws or logs a console error.
import { test as base, expect } from '@playwright/test';

export const KEY = 'golf-scorecard-v1';

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await use(page);
    expect(errors, 'page errors').toEqual([]);
  }
});

export { expect };

export const blankHole = (fields = {}) => ({ par: '', fw: '', g1: '', g2: '', putts: '', score: '', ...fields });

/** A full 18-hole round; `holeFn(i)` returns the fields for hole i. */
export function makeRound(id, holeFn = () => ({}), extra = {}) {
  return {
    id: String(id),
    name: '',
    date: '2026-01-01',
    hole: 0,
    holes: Array.from({ length: 18 }, (_, i) => blankHole(holeFn(i))),
    ...extra
  };
}

/** Replace stored data and reload so the app starts from it. */
export async function seed(page, state, path = '/') {
  await page.goto(path);
  await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [KEY, state]);
  await page.reload();
}

export const view = (page, name) => page.locator(`#view-${name}`);

/** Navigate via the app's own buttons and wait for the screen. */
export async function openCard(page) {
  await page.getByRole('button', { name: '‹ Card' }).click();
  await expect(view(page, 'card')).toBeVisible();
}

export async function openFromCard(page, name) {
  await view(page, 'card').locator('.navrow').getByRole('button', { name }).click();
  await expect(view(page, name.toLowerCase())).toBeVisible();
}

export const holeButton = (page, label) => view(page, 'hole').locator(`button[aria-label="${label}"]`);
export const holeTitle = (page) => view(page, 'hole').locator('.title');
