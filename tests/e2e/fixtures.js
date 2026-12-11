// Shared Playwright helpers. Every test fails if the page throws or logs a console error.
import { test as base, expect } from '@playwright/test';

export const KEYS = { data: 'golf-scorecard:data', settings: 'golf-scorecard:settings' };

export const test = base.extend({
  // Console errors matching these patterns don't fail the test (for tests that expect them).
  allowedErrors: [[], { option: true }],
  // File sharing (the iPhone share sheet). 'off': unavailable, so files download (stable in every
  // browser). 'save' / 'cancel': a fake share sheet that records the file or is dismissed.
  share: ['off', { option: true }],
  page: async ({ page, allowedErrors, share }, use) => {
    await page.addInitScript((mode) => {
      if (mode === 'off') {
        Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined, configurable: true });
        Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true });
        return;
      }
      window.__shared = [];
      Object.defineProperty(Navigator.prototype, 'canShare', { value: (d) => !!d?.files?.length, configurable: true });
      Object.defineProperty(Navigator.prototype, 'share', {
        configurable: true,
        value: async (d) => {
          if (mode === 'cancel') throw new DOMException('Share canceled', 'AbortError');
          const f = d.files[0];
          window.__shared.push({ name: f.name, type: f.type, text: await f.text() });
        }
      });
    }, share);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await use(page);
    expect(
      errors.filter((e) => !allowedErrors.some((re) => re.test(e))),
      'page errors'
    ).toEqual([]);
  }
});

export { expect };

export const blankHole = (fields = {}) => ({
  par: null,
  fairway: null,
  scoringZone: null,
  convert: null,
  shanks: null,
  beers: null,
  soju: null,
  putts: null,
  score: null,
  ...fields
});

/** A full 18-hole round; `holeFn(i)` returns the fields for hole i. */
export function makeRound(id, holeFn = () => ({}), extra = {}) {
  return {
    id: String(id),
    name: '',
    date: '2026-01-01',
    currentHole: 0,
    holes: Array.from({ length: 18 }, (_, i) => blankHole(holeFn(i))),
    ...extra
  };
}

/** Saved-data wrapper: rounds plus which one is open (defaults to the last). */
export const dataOf = (rounds, currentRoundId = rounds[rounds.length - 1].id) => ({
  version: 1,
  currentRoundId,
  rounds
});

/** Replace stored data (and optionally settings), then reload so the app starts from it. */
export async function seed(page, data, path = '/', settings = null) {
  await page.goto(path);
  await page.evaluate(
    ([keys, d, st]) => {
      localStorage.clear();
      localStorage.setItem(keys.data, JSON.stringify(d));
      if (st) localStorage.setItem(keys.settings, JSON.stringify({ version: 1, ...st }));
    },
    [KEYS, data, settings]
  );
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
