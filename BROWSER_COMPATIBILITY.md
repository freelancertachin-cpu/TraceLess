# Browser compatibility

**Only one environment has been tested.** Everything else is listed as *Not tested*; the "expected" notes are API-availability reasoning, not test results.

## Tested
| Browser | Version / platform | Result |
|---|---|---|
| Chromium (Playwright headless shell) | HeadlessChrome 158.0.8127.107, Linux x86_64 | 32/32 end-to-end checks pass, no console errors, no off-origin requests |
| Chrome (desktop, headed) | — | **Not tested** |
| Edge | — | **Not tested** (Chromium-based; expected similar, unverified) |
| Firefox | — | **Not tested** |
| Safari (macOS) | — | **Not tested** |
| Chrome on Android | — | **Not tested** (layout checked only at a 390 px viewport in Chromium) |
| Safari on iOS | — | **Not tested** |

## Features and the browser APIs they rely on
| Feature | API | Chromium 158 (tested) | Other browsers |
|---|---|---|---|
| File intake, drag & drop | File API, DataTransfer | Works | Not tested |
| SHA-256 | `crypto.subtle` (secure context) | Works | Not tested; a pure-JS fallback is used when unavailable (fallback verified only in Node) |
| History | IndexedDB, `localStorage` | Works, persists across reload | Not tested; in-memory fallback if blocked (not browser-tested) |
| Compressed PNG text (zTXt/iTXt) | `DecompressionStream` | Works | Not tested; shows "could not be decoded" if missing |
| Preview / conversion decode | `createImageBitmap`, `<img>` | JPEG, PNG, WebP, GIF, BMP decode | Format-dependent; AVIF/HEIC/TIFF decoding varies by browser |
| Conversion encode | `canvas.toBlob` | JPEG ✓ PNG ✓ WebP ✓ **AVIF ✗** | Probed at runtime; the app lists only encoders the browser actually returns |
| Pick a GIF/WebP frame | `ImageDecoder` | Available | Not tested; expected unavailable outside Chromium → frame 1 only (the UI says so) |
| Dark mode | CSS custom properties, `prefers-color-scheme` | Works | Not tested |
| CSP in `<meta>` | — | Enforced; no violations | Not tested |

## Format support (this tool, not the browser)
See the capability table in the app (generated from `src/formats/registry.js`) and `README.md`. Cleaning: JPEG, PNG, WebP, GIF. Editing: JPEG EXIF, PNG tEXt. TIFF: read-only tags. BMP/AVIF/HEIC/RAW: recognition only. HEIC/RAW decoding would need large WASM decoders and is not included.
