# Golf Scorecard

Static web app, no backend. Data lives in the browser's localStorage; use Export/Import to back up.

Rows: Par, Fairway hit, 100-yd game, 3-shot game, Putts, Score.

## Run locally
    python3 -m http.server 8000   # then open http://localhost:8000

## Deploy (GitHub Pages, free for public repos)
1. Repo Settings > Pages > Source: Deploy from a branch, branch `main`, folder `/ (root)`.
2. The site is served at https://dg-pmarcelo.github.io/golf-scorecard/
3. Every push to `main` redeploys. Bump `CACHE` in `sw.js` when you change files.

## Install on iPhone
Open the URL in Safari > Share > Add to Home Screen.
