// The Content-Security-Policy blocks scripts that aren't the site's own files.
import { test, expect } from './fixtures.js';

test.use({ allowedErrors: [/Content Security Policy|Refused to/i] });

test('injected inline and third-party scripts do not run', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const violations = [];
    document.addEventListener('securitypolicyviolation', (e) => violations.push(e.violatedDirective));
    const inline = document.createElement('script');
    inline.textContent = 'window.__inlineRan = true;';
    document.body.appendChild(inline);
    const remote = document.createElement('script');
    remote.src = 'https://example.com/evil.js';
    document.body.appendChild(remote);
    await new Promise((r) => setTimeout(r, 300));
    return { ran: window.__inlineRan === true, violations };
  });
  expect(result.ran).toBe(false);
  expect(result.violations.some((d) => d.startsWith('script-src'))).toBe(true);
});

test('the app itself runs with no policy violations', async ({ page }) => {
  const violations = [];
  await page.exposeFunction('__reportViolation', (d) => violations.push(d));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) => window.__reportViolation(e.violatedDirective))
  );
  for (const v of ['hole', 'card', 'history', 'settings']) {
    await page.goto('/#' + v);
    await page.reload();
  }
  await page.goto('/');
  await page.getByRole('button', { name: 'Par 4' }).click();
  await page.getByRole('button', { name: 'Increase score' }).click();
  await page.waitForTimeout(3500); // let the par celebration (inline styles via CSSOM) run
  expect(violations).toEqual([]);
});

test('network calls may go only to this site and OpenGolfAPI', async ({ page }) => {
  await page.route('https://api.opengolfapi.org/**', (r) => r.fulfill({ json: { courses: [] } }));
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const tryFetch = (url) =>
      fetch(url).then(
        () => 'allowed',
        () => 'blocked'
      );
    return {
      api: await tryFetch('https://api.opengolfapi.org/v1/courses/search?q=abc'),
      other: await tryFetch('https://example.com/collect')
    };
  });
  expect(result).toEqual({ api: 'allowed', other: 'blocked' });
});
