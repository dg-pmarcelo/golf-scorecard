# Working on golf-scorecard

Instructions for AI coding agents (Claude, Kiro, others) and humans.

## Project
- Personal side project: a static golf scorecard PWA. Vanilla HTML/CSS/JS with ES modules.
  No framework, no bundler, no build step, no backend. Data lives in the browser's localStorage.
- Hosted free on GitHub Pages from this public repo. Never add anything that costs money
  (paid services, larger or macOS/Windows CI runners, artifact uploads).
- The plan for ongoing cleanup is in `docs/PLAN.md`. Keep its checkboxes current.

## Accounts and git
- Use the owner's personal GitHub account `dg-pmarcelo` only. This project has nothing to do
  with any employer org; never create repos, issues, or PRs under an organization.
- Commit author email must be the GitHub noreply address
  `97469600+dg-pmarcelo@users.noreply.github.com` (set locally in this repo's git config).
- Don't add AI-tool attribution to commits.

## Before every commit
1. Run `npm test` (unit tests, then Playwright in Chromium and WebKit). It must pass.
   The pre-commit hook runs it too; don't bypass it with `--no-verify`.
2. Add or update tests for any behavior you change: pure logic in `tests/unit/`,
   user-visible behavior in `tests/e2e/`.
3. If any file the site serves changed, bump `CACHE` in `sw.js`, and add new site files to
   its `FILES` list, so installed phones pick up the update.

## Setup
    npm install                              # also enables the pre-commit hook
    npx playwright install chromium webkit   # browsers for the e2e tests
    npm start                                # serve at http://localhost:8000

## Layout
- `index.html`, `app.js`: page and UI code.
- `js/domain/`: golf rules and stats (pure functions, no DOM).
- `js/data/`: data formats such as CSV export (pure functions).
- `sw.js`: offline cache. `manifest.webmanifest` and icons: home-screen install.
- `tests/unit/` (`node --test`), `tests/e2e/` (`@playwright/test`, config in `playwright.config.js`).
