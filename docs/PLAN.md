# Cleanup plan

Goal: keep the app a free, static, no-build site, but organize the code so it can grow
(more features, a different storage backend, more contributors) without a rewrite.

Constraints that hold for every phase:
- No framework, no bundler, no backend, no paid services. Browsers load ES modules directly.
- Hosting stays on GitHub Pages from this public repo.
- CI uses only standard GitHub-hosted runners (`ubuntu-latest`), which are free for public
  repositories, and uploads no artifacts (artifact storage is the one thing with a quota).
  Source: https://docs.github.com/en/billing/concepts/product-billing/github-actions
- Every phase: run `npm test`, bump `CACHE` in `sw.js` if site files changed, commit, push to `main`.

Status legend: [ ] todo, [x] done.

## Phase 1: tests and CI
- [x] Move pure logic (number parsing, vs-par, Scoring Zone target, totals, round summary,
      CSV) out of `app.js` into ES modules under `js/` so it can be unit tested in Node.
      `app.js` becomes a module that imports them.
- [x] Unit tests with Node's built-in runner (`node --test`) in `tests/unit/`.
- [x] Browser tests with `@playwright/test` in `tests/e2e/`, replacing the throwaway scripts.
      Run in Chromium and WebKit (WebKit is the engine iOS Safari uses), at a phone viewport.
      Use Playwright's fake clock instead of real waits for auto-advance and celebrations.
- [x] `package.json` (dev dependencies only) with `npm test` running both suites.
- [x] Git pre-commit hook in `.githooks/` that runs `npm test`; `npm install` enables it.
- [x] `AGENTS.md` with the working rules (test before commit, bump CACHE, noreply email,
      personal account only), referenced from `CLAUDE.md` and `.kiro/steering/`.
- [x] GitHub Actions workflow running `npm test` on every push and pull request.

## Phase 2: storage
- [x] `js/data/store.js`: the only code that touches `localStorage`. Exposes
      `loadRounds/saveRounds/loadSettings/saveSettings` so a future backend
      (IndexedDB, a server) replaces one module.
- [x] `js/data/schema.js`: one documented format with a `version` field, a factory for
      empty rounds, and validation used by both load and Import.
- [x] Clear field names and types: `scoringZone`/`convert` instead of `g1`/`g2`;
      fairway `hit|left|right|short`; games `pass|fail`; numbers as numbers or `null`.
- [x] Settings stored separately from rounds; drop the `autoAdvanceChosen` workaround.
- [x] Ask the browser to keep the data (`navigator.storage.persist()`).
- No migrations: there is no saved data to carry over. The old `golf-scorecard-v1` key is ignored.

## Phase 3: modules
- [x] Split `app.js` into:
      `js/main.js`, `js/state.js`, `js/domain/{rules,stats}.js`, `js/data/{schema,store,export}.js`,
      `js/ui/{dom,router,effects,theme}.js`, `js/ui/views/{hole,card,history,settings}.js`.
- [x] Move CSS from `index.html` into `css/styles.css`.
- [x] Modern syntax (`const`/`let`, arrow functions); iOS 16+ supports it natively.
- [x] Service worker precaches every module; a unit test fails if one is missing.
- [x] Offline e2e test (service worker on, network off).

## Phase 4: other improvements
- [x] One update flow: views read state and call actions; actions change state, save, and
      re-render (`js/app-state.js`, unit tested). Card number cells save with `{ render: false }`
      and update totals in place, so the iPhone keyboard stays up while typing.
- [x] Random round ids (two rounds made in the same millisecond used to collide).
- [x] ESLint + Prettier, `.editorconfig`, run in CI and the pre-commit hook.
- [x] Type checking from JSDoc (`tsconfig.json`, `checkJs`, strict null checks), run by `npm test`.
      Data types are defined once in `js/data/schema.js`.
- [x] Content-Security-Policy `<meta>` allowing only same-origin scripts and styles, with an
      e2e test proving an injected script is blocked.
- [x] No manual cache bump: `npm run stamp` (run by the pre-commit hook) sets `CACHE` to a hash
      of the site files and regenerates the offline file list; a unit test fails if it's stale.
      Kept branch-based Pages deploys instead of an Actions deploy: an Actions deploy uploads a
      Pages artifact, and this setup avoids artifacts entirely. The trade-off is that a push
      that fails CI still deploys; the pre-commit hook runs the same tests first.
