# Golf Scorecard

Static web app, no backend. Rounds and settings live in the browser's localStorage (format: `js/data/schema.js`).
Back up with Export > JSON (backup): on iPhone the share sheet opens, so choose Save to Files > iCloud Drive.
Restore with Import, which can pick the file from iCloud Drive. Export > CSV is for spreadsheets.
The History page reminds you when rounds have changed and the last backup is a week old (or never).

Rows: Par, Fairway hit, Scoring Zone, Convert, Shanks, Putts, Score.
Drinks: beer and soju counters on each hole (Settings > Track drinks to hide them). Stats show drinks per
round, score by drinks so far, and front vs back nine.

- Scoring Zone: reach the 100-yard mark in par minus 2 shots (par 5 in 3, par 4 in 2, par 3 in 1).
- Convert: hole out in 3 shots from 100 yards.

## Stats
The Stats screen (from the Card screen or History) shows trends across completed rounds (score, putts,
fairways, Scoring Zone, Convert, shanks), average score on par 3s, 4s and 5s, where fairway misses go,
putting (per hole, 1-putts, 3-putts) and your best round, best nine and fewest putts.

## Course lookup
On the Card screen, **Find course** searches US courses and fills in the round name and pars.
Courses you pick are saved on the phone and work offline; **Copy pars from your last round here**
reuses pars from an earlier round with the same name. Manual entry always works.

Course data from [OpenGolfAPI](https://opengolfapi.org) (free, no key), © OpenStreetMap
contributors, licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Only the search text is sent to OpenGolfAPI.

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
