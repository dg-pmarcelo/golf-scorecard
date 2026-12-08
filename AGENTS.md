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
1. Run `npm test` (lint + format check, type check, unit tests, then Playwright in Chromium
   and WebKit). It must pass. `npm run format` fixes formatting and simple lint issues.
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
- `index.html`: page skeleton (one `<section id="view-NAME">` per screen). `css/styles.css`: all styles.
- `js/main.js`: entry point; wires screens to the router.
- `js/app-state.js`: state plus `actions`, the only way to change it (see the comment at the top).
  `js/state.js` creates the app's instance on localStorage.
- `js/domain/`: golf rules (`rules.js`) and totals/stats (`stats.js`). Pure functions, no DOM.
- `js/data/schema.js`: the saved data format (documented at the top), factories, validation.
  Change the format only here, and bump `SCHEMA_VERSION` with a migration once real data exists.
- `js/data/store.js`: the only code that touches localStorage. Keys `golf-scorecard:data`
  and `golf-scorecard:settings`.
- `js/data/export.js`: CSV export (pure functions).
- `js/ui/`: DOM helpers (`dom.js`), hash router (`router.js`), theme, effects (celebrations,
  haptics, wake lock), and one module per screen in `js/ui/views/`.
- `sw.js`: offline cache (list every served file in `FILES`). `manifest.webmanifest` and icons:
  home-screen install.
- `tests/unit/` (`node --test`), `tests/e2e/` (`@playwright/test`, config in `playwright.config.js`).

## Conventions
- Build DOM with `el()`/`button()` from `js/ui/dom.js`; never assign user text to `innerHTML`.
- Element ids must not equal a view name (`hole`, `card`, `history`, `settings`), or the
  browser scrolls to them on navigation.
- Rules and calculations go in `js/domain/` with unit tests, not in view code.
- Look up page elements with `byId()`/`one()` (typed, and they fail loudly if missing).
- Document function parameters with JSDoc; `npm run typecheck` checks them.
