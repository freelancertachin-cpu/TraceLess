# Deployment

TraceLess is a static site: serve the repository root (or the extracted ZIP) with any web server. There is nothing to build and no environment variables or secrets.

## Run locally
```bash
python3 -m http.server 8080        # http://localhost:8080
```
Requirements for development tests only: Node ≥ 18, Python 3 with `Pillow` and `playwright` (+ `playwright install chromium`).

## Validate
```bash
node scripts/check.js              # references, syntax, forbidden strings, remote URLs
node tests/run.js                  # logic tests
python3 tests/validate_outputs.py  # Pillow cross-check of the files tests/run.js wrote
python3 tests/e2e.py               # real Chromium end-to-end
node scripts/package.js            # writes dist/TraceLess-Website-Upgrade.zip
```

## Hosting notes
* Serve over HTTPS (Web Crypto, IndexedDB and `ImageDecoder` need a secure context; localhost counts).
* Keep the `<meta http-equiv="Content-Security-Policy">` in `index.html`; if you can send headers, also send an equivalent `Content-Security-Policy` header plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.
* All paths are relative, so the site works from a sub-directory (e.g. GitHub Pages project sites).

## Cloudflare considerations
The original page contained a Cloudflare bot-challenge script. It was injected by the host, not authored, and has been removed from the source. If the site sits behind Cloudflare, features such as **Bot Fight Mode / JavaScript Detections / Browser Insights / Rocket Loader / Email Obfuscation** can inject scripts again. Those requests are blocked by this page's CSP (`script-src 'self'`, `connect-src 'none'`) and will show as console CSP warnings, but for a clean "no third-party code" claim disable those features for this hostname in the Cloudflare dashboard. Do not claim "no network requests" for a deployment where you have not checked the response HTML.

## Publishing your work to GitHub
```bash
unzip TraceLess-Website-Upgrade.zip -d TraceLess-upgrade      # or use your working folder
git clone https://github.com/freelancertachin-cpu/TraceLess.git && cd TraceLess
git checkout main && git pull
git checkout -b traceless-pro-upgrade
# copy the extracted files over the clone (keep .git), then:
git status
git add -A
git commit -m "Add TraceLess PRO upgrade: modular architecture, verified cleaning, editor, converter, reports, history"
git push -u origin traceless-pro-upgrade
```
Suggested smaller commits: `git add src/utils src/formats src/metadata` → "Implement core format and metadata architecture"; `src/privacy src/processing` → "Add privacy scanning, cleaning, editing and verification"; `src/reports src/history src/app index.html` → "Add reports, history, batch UI and dark mode"; `tests scripts` → "Add test suites and validation scripts"; docs → "Add documentation and compatibility reports".

`dist/TraceLess-Website-Upgrade.zip` is a small file and can be committed. **Do not merge into `main` until you have reviewed the branch.**

## GitHub Release with the ZIP (manual)
1. GitHub → *Releases* → *Draft a new release*.
2. Tag `v2.0.0`, target `traceless-pro-upgrade` (or `main` after you merge), title "TraceLess 2.0.0".
3. Drag `TraceLess-Website-Upgrade.zip` into the assets box, paste notes from `CHANGELOG.md`.
4. Save as **draft**; publish only when ready. (CLI alternative: `gh release create v2.0.0 dist/TraceLess-Website-Upgrade.zip --draft --target traceless-pro-upgrade`.)
