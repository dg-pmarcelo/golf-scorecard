# Golf Scorecard

Static web app, no backend. Data lives in the browser's localStorage; use Export/Import to back up.

Rows: Par, Fairway hit, 100-yd game, 3-shot game, Putts, Score.

## Run locally
    python3 -m http.server 8000   # then open http://localhost:8000

## Deploy (Cloudflare Pages, private repo OK)
1. Push this repo to a private GitHub repo on your personal account.
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git, pick the repo.
3. Framework preset: None. Build command: empty. Output directory: `/`.
4. Every `git push` to main redeploys. Bump `CACHE` in `sw.js` when you change files.

## Install on iPhone
Open the URL in Safari > Share > Add to Home Screen.
