# Changelog

## 2.0.0 — PRO upgrade (branch `traceless-pro-upgrade`)

### Added
* Modular source tree (`src/`), strict Content-Security-Policy, self-hosted logo asset.
* Multi-file queue, drag & drop, signature-based detection, mislabeled/empty/truncated/non-image handling.
* Full metadata reader for JPEG, PNG, WebP, GIF; read-only TIFF tags; recognition for BMP/AVIF/HEIC/RAW.
* Privacy scanner with category + High/Medium/Low risk model and explicit "not inspected" lists.
* Evidence-based AI/provenance inspector (no score, no certainty claims, C2PA presence only).
* Selective and comprehensive cleaning engines (segment/chunk-aware) with EXIF rebuild, orientation preserved.
* Verification engine: re-reads output, per-field statuses, image-data comparison, GIF frame/timing/loop checks.
* Metadata editor (JPEG EXIF ASCII fields + Orientation; PNG tEXt).
* Converter (JPEG/PNG/WebP/AVIF where supported) with output decode check; GIF preserve/static modes.
* Batch cleaning with cancel, retry, per-file results and ZIP export; before/after comparison; SHA-256.
* Reports: on-screen, technical JSON, locally generated PDF (values hidden by default).
* Local history (IndexedDB) with masking, optional hashes, delete/clear; dark mode; accessible tabs; responsive layout.
* Test suites: Node (21), Chromium end-to-end (32), Pillow cross-checks (11).

### Changed
* "Remove personal EXIF" → a category-based cleaner; ICC and C2PA are kept by default.
* File limits are budget-based rather than a flat 60 MB.
* A clean that finds nothing no longer yields a "success" copy.

### Removed
* Cloudflare challenge snippet from the authored source.
* "AI probability score" row (no calibrated score exists).

### Fixed
* Regex AI detection run over whole binary segments → now matched against parsed field values only.
* PNG text chunks (prompts) are now visible and removable.

### Technical decisions
* No third-party libraries (ZIP, PDF, SHA-256 fallback, EXIF writer are in-repo and tested).
* EXIF rewrite drops MakerNote, thumbnail and interoperability data because their absolute offsets cannot be rewritten safely.
* No Web Workers (they cannot be loaded from `file://` and the code path stayed single-threaded for verifiability); work is split into awaited steps instead.
