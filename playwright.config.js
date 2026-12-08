import { defineConfig } from '@playwright/test';

const PORT = 8123;

// Phone-sized viewport; Chromium plus WebKit (the engine behind iOS Safari).
const phone = { viewport: { width: 375, height: 667 }, hasTouch: false };

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'list' : 'line',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    // Service workers would cache files between tests; the app works without one.
    serviceWorkers: 'block',
    trace: 'off'
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', ...phone } },
    { name: 'webkit', use: { browserName: 'webkit', ...phone } }
  ],
  webServer: {
    command: `python3 -m http.server ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'pipe'
  }
});
