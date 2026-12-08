# Golf Scorecard

Static web app, no backend. Rounds and settings live in the browser's localStorage (format: `js/data/schema.js`).
Use Export > JSON (backup) and Import to back up and restore; Export > CSV is for spreadsheets.

Rows: Par, Fairway hit, Scoring Zone, Convert, Shanks, Putts, Score.

- Scoring Zone: reach the 100-yard mark in par minus 2 shots (par 5 in 3, par 4 in 2, par 3 in 1).
- Convert: hole out in 3 shots from 100 yards.

## Run locally
    npm start      # or: python3 -m http.server 8000, then open http://localhost:8000

## Tests
    npm install                              # dev tools only; also enables the pre-commit hook
    npx playwright install chromium webkit   # one-time browser download
    npm test                                 # unit tests + browser tests (Chromium and WebKit)

CI runs the same tests on every push (free on public repos). Contributor and agent rules: `AGENTS.md`.

## Deploy (GitHub Pages, free for public repos)
1. Repo Settings > Pages > Source: Deploy from a branch, branch `main`, folder `/ (root)`.
2. The site is served at https://dg-pmarcelo.github.io/golf-scorecard/
3. Every push to `main` redeploys. The offline cache version updates itself (`npm run stamp`, run by the pre-commit hook).

## Install on iPhone
Open the URL in Safari > Share > Add to Home Screen.
