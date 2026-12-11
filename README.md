# TraceLess

**Remove digital traces. Keep your content.** TraceLess is an independent, browser-only image privacy tool. It inspects what an image file reveals about you, removes it, and then *re-reads the output* to confirm the result. Nothing is uploaded.

Repository: <https://github.com/freelancertachin-cpu/TraceLess> · Version 2.0.0

## Main features

| Area | What it does |
|---|---|
| Intake | Drag & drop or file picker, multiple files, validation by **file signature** (extension/MIME are only compared), mislabeled/empty/truncated files handled with clear messages. |
| Metadata viewer | Searchable, grouped fields: EXIF (all IFDs incl. GPS), XMP, IPTC, ICC, JPEG COM, PNG text/eXIf/tIME, WebP RIFF chunks, GIF comments/extensions. Each field has a category, risk level and "removable/editable" flags. |
| Privacy scanner | High / Medium / Low risk summary with a documented legend, plus a list of what was and was **not** inspected. |
| AI source & provenance | Evidence-based: declared digital-source-type, generator strings, Stable Diffusion/ComfyUI parameters, C2PA presence. No score. Does **not** verify C2PA signatures and does **not** detect SynthID or invisible watermarks. |
| Cleaning | Selective or comprehensive. JPEG, PNG, WebP, GIF. Orientation is always kept; ICC and C2PA are kept unless you opt in (C2PA needs confirmation). |
| Verification | Output is re-parsed; every field gets a status (*Removed and verified*, *Preserved*, *Not present*, *Unsupported*, *Failed*) and the image-bearing bytes are compared with the original. "Nothing found" is never shown as success. |
| Editor | JPEG: EXIF ASCII fields (Make, Model, Software, dates, Artist, Copyright, …), Orientation, deletion. PNG: tEXt chunks. |
| Converter | JPEG / PNG / WebP (and AVIF where the browser can encode it) through the browser's own canvas encoders, with the output decoded and checked. |
| GIF | *Preserve animation* (frames, delays and loop count verified) or *Create static image* (frame chosen by you; frame picking needs `ImageDecoder`, Chromium only). |
| Batch | Sequential queue, per-file results, cancel, retry, "Clean all", ZIP export with per-file JSON reports. |
| Compare | Side-by-side, before/after slider, size/metadata statistics, optional decoded-pixel comparison. |
| Hashes | SHA-256 of input and output (Web Crypto, JavaScript fallback on insecure contexts). |
| Reports | On-screen summary, technical JSON, and a PDF generated locally. Metadata **values are hidden by default**. |
| History | Local IndexedDB list of operations (no images, no values), filename masking, optional hash storage, clear/delete. |
| UI | Existing TraceLess identity kept; dark mode (system/light/dark), keyboard-accessible tabs, responsive layout. |

## Technology stack

Plain HTML, CSS and JavaScript (classic scripts, one shared `TL` namespace). **No runtime dependencies, no build step, no network access.** Tests use Node 18+, Python 3 with Pillow and Playwright (dev only).

## Architecture

```
index.html                  entry page (strict Content-Security-Policy)
src/app/                    app.js (queue + operations), panels.js (UI panels), styles.css, theme.js
src/utils/                  util.js (escape, CRC, SHA-256, names), zip.js (ZIP writer)
src/formats/                registry.js (signatures, capability matrix, limits), containers.js (JPEG/PNG/WebP/GIF walkers)
src/metadata/               tiff.js (EXIF parse/rebuild), reader.js (all readers)
src/privacy/                analyzer.js (categories, risk), provenance.js (evidence)
src/processing/             clean.js (cleaner + editor), verify.js, convert.js
src/reports/                report.js, pdf.js (own PDF writer)
src/history/                history.js (IndexedDB)
tests/                      run.js (Node), e2e.py (Chromium), validate_outputs.py (Pillow), samples/
docs/                       AUDIT.md, REQUIREMENTS_STATUS.md, SPECIFICATION_WORKING.md
```

Processing runs on the main thread in awaited steps (no Web Workers — see limitations).

## Installation and usage

```bash
git clone https://github.com/freelancertachin-cpu/TraceLess.git
cd TraceLess
python3 -m http.server 8080      # or any static server; then open http://localhost:8080
```

Opening `index.html` directly from disk also works in most browsers, but IndexedDB history and Web Crypto behave best on `http://localhost` or HTTPS. Then drop images in, open a file, and use the tabs: **Overview → Metadata → Clean → Edit → Convert → Compare → Report**. Original files are never modified; every result is a new download.

## Privacy approach

* Files are read with the File API and processed in memory. Nothing is sent anywhere: the page's CSP sets `connect-src 'none'`, loads no third-party code, fonts or analytics, and the test suite asserts that no network request leaves the origin.
* Metadata and filenames are treated as untrusted and always HTML-escaped; downloads use sanitized names.
* History stores only operation summaries (optionally masked names / hashes) in your browser's IndexedDB. You can clear it at any time.
* The old Cloudflare challenge snippet in the original source was removed; see `DEPLOYMENT.md` for host-side considerations.

## Supported formats and limitations (short version)

Cleaning: JPEG, PNG, WebP, GIF. Editing: JPEG (EXIF), PNG (tEXt). Reading only: TIFF (tags). Recognition only: BMP (no metadata structures), AVIF, HEIC/HEIF, RAW. Full table in the app and in `BROWSER_COMPATIBILITY.md`. Key limits: rewriting EXIF removes MakerNote/thumbnail/interop data; XMP and IPTC are removed as whole blocks; C2PA is detected but never validated; pixel-level watermarks are not detected; conversion drops all metadata and applies EXIF orientation; only Chromium has been tested. See `docs/REQUIREMENTS_STATUS.md` for everything not implemented.

## Documentation

[CHANGELOG](CHANGELOG.md) · [TESTING_REPORT](TESTING_REPORT.md) · [BROWSER_COMPATIBILITY](BROWSER_COMPATIBILITY.md) · [DEPLOYMENT](DEPLOYMENT.md) · [Audit](docs/AUDIT.md) · [Requirements status](docs/REQUIREMENTS_STATUS.md)
