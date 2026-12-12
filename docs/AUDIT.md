# Technical audit of the original TraceLess source (single `index.html`, 834 lines)

## Architecture
Single self-contained file: inline CSS, one inline IIFE script, inline base64 logo, no libraries. Card layout in the TraceLess red/black/grey identity.

## Existing features (all preserved)
Single-file picker + drop zone, 60 MB cap, JPEG/PNG magic-byte detection, preview, regex-based AI-source check, "Remove personal EXIF" toggle, copy-based processing (original never mutated), download as `name-privacy-copy.jpg|png`.

## Findings
1. **Narrow cleaner.** Only the GPS IFD, three serial tags and image-ID tags were zeroed. XMP, IPTC, ICC, MakerNote, owner/author, model, dates, thumbnails and PNG text chunks were untouched; the UI name "Remove personal EXIF" overstated this.
2. **No verification.** Results were reported from the scrubber's own counters, not by re-reading the output.
3. **AI check used raw regex over latin-1 text** of whole segments; broad terms (`copilot`, `runway`, `flux`) could false-positive, and any hit was labelled "ai" even when it was merely a software string.
4. **C2PA** detected by string match only, presented without saying signatures are not validated.
5. **Dead UI row:** "AI probability score: Not available" (removed, not replaced with an invented score).
6. **PNG tEXt/iTXt/zTXt** (where generators keep prompts) were never parsed or cleaned.
7. **Single file only**; no batch, history, theme, reports; flat 60 MB limit with no dimension/memory estimate.
8. **Network:** the only network-related code was a Cloudflare bot-challenge snippet injected by the host (hidden iframe loading `/cdn-cgi/challenge-platform/...`). It was not authored code and conflicts with an unconditional "nothing leaves your browser" claim. It was removed from the source.
9. **Compatibility/performance:** no worker usage; whole file copied in memory (acceptable for the size cap); no Safari/Firefox-specific problems identified by reading the code (not browser-tested).
10. **Security:** values were inserted via `textContent` in most places (good); no storage usage; no `eval`.

## Behaviour changes made on purpose
* Clean output keeps the original `-privacy-copy` suffix.
* The 60 MB cap became a budget derived from file size, dimensions and `navigator.deviceMemory` when available.
* "Nothing removed" is now shown as a warning and produces no output file (the original produced a copy).
* Verification failure withholds the download.
