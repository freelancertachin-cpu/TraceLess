# Requirements status vs. the upgrade specification

## Implemented and tested (Chromium + Node + Pillow)
Browser-only processing · originals never modified · signature-based detection · capability matrix · metadata viewer · privacy scanner · evidence-based provenance (no score) · selective & comprehensive cleaning (JPEG/PNG/WebP/GIF) · verification by re-reading output · editor (JPEG EXIF ASCII + Orientation, PNG tEXt) · conversion (canvas encoders) · GIF preserve / static modes · batch with cancel/retry/ZIP · before/after comparison + decoded-pixel check · SHA-256 · on-screen, JSON and PDF reports · local history · drag & drop · dark mode · English-only UI · size/dimension/memory budget · safe rendering (escaped text, sanitized filenames) · CSP with no network.

## Partially implemented (and how)
* **Advanced editor:** no GPS editing, no XMP/IPTC field editing, no WebP/GIF editing, no editing of zTXt/iTXt text.
* **Selective cleaning:** EXIF is field-category based; XMP, IPTC (whole Photoshop IRB block), PNG text chunks and GIF comments are removed per block/category, not per field.
* **WebP:** EXIF/XMP/ICC/C2PA/unknown chunks read and removed; animated frames are not inspected (kept byte-for-byte).
* **PNG:** APNG detected, frames not inspected.
* **Pixel verification:** compares the bytes that carry image data (tables, scan/IDAT/bitstream, frames) before and after cleaning, plus an optional canvas-decoded comparison in the Compare tab; it is not a perceptual comparison.
* **Responsiveness during large jobs:** work is split into awaited steps and cancellation is honoured between steps, but a single large step (e.g. a 100 MB hash) still runs on the main thread.
* **Browser matrix:** only Chromium tested.

## Not implemented
* Web Workers / OffscreenCanvas.
* Cleaning, editing or metadata reading for AVIF, HEIC/HEIF, RAW and BMP (BMP has none); TIFF is read-only.
* C2PA signature/certificate validation; SynthID or any invisible-watermark detection; any AI-or-not classifier or probability.
* Decoding HEIC/RAW (needs WASM decoders), TIFF/BMP/GIF encoding, animated output of any converted format.
* MakerNote parsing (it is listed as an opaque block and removed on EXIF rewrite).
* Encrypted/password-protected image handling (no such formats are supported).
