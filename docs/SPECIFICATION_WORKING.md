> Working copy of the upgrade specification. Brand references from an earlier document were corrected to TraceLess and the unrelated website line was removed. Requirements are otherwise unchanged.

# TraceLess Image Privacy Platform --- Upgrade Specification

**Document type:** Technical implementation brief for Claude\
**Project:** TraceLess Image Privacy, Metadata & AI Provenance Analysis
Platform\
**Implementation input:** The owner will provide the existing website
source file(s), including the current HTML file.\
**Primary output:** A fully updated, tested, deployment-ready
implementation that preserves the existing product identity.

------------------------------------------------------------------------

## 1. Mission and working instructions

Upgrade the supplied existing website into a professional, browser-first
image privacy and metadata platform. This is an upgrade of an existing
product, not permission to replace it with an unrelated template or
redesign it from scratch.

**Do not start coding immediately.** First inspect every supplied source
file and understand the current architecture, UI, features,
dependencies, and limitations. Then provide a concise audit and
implementation plan. After that, implement the work in phases and test
each phase.

The owner intends to review the updated files and publish them manually.
Do not publish, deploy, change DNS, or modify the live website.

### Non-negotiable requirements

1.  Preserve all existing working features unless the owner explicitly
    approves a change.
2.  Preserve the current design identity and recognizable layout. Polish
    spacing, hierarchy, responsiveness, accessibility, and interaction
    quality without an unnecessary redesign.
3.  Keep the interface language **English**.
4.  Perform image reading, scanning, editing, cleaning, conversion,
    hashing, and report generation locally in the user's browser
    wherever technically possible.
5.  Never upload user images or their embedded metadata to a server,
    external API, analytics service, or third-party storage.
6.  Never overwrite or modify the original input file. Every operation
    must produce a separate output copy.
7.  Do not claim a format, metadata tag, AI detector, or operation is
    supported unless it is genuinely implemented and tested.
8.  Never report a metadata field as removed unless the output has been
    re-read and verified.
9.  Never equate "no metadata found" with "AI-generated" or "not
    AI-generated."
10. Do not silently discard animation, transparency, color profiles,
    pages, frames, or other meaningful image properties.
11. Do not introduce fake progress, fake scan results, placeholder
    controls, or success messages for operations that did not complete.
12. Do not add unnecessary backend services. This project is intended to
    work as a static/browser application unless the existing
    architecture has a documented, unavoidable requirement. If a feature
    cannot safely work in-browser, explain the limitation and request
    approval rather than quietly uploading data.

------------------------------------------------------------------------

## 2. Required deliverables

Return all of the following:

-   Complete updated source file(s), not partial snippets.
-   If the current project is a single-file HTML application, return the
    complete updated HTML file and preserve that deployment model unless
    there is a compelling technical reason to change it.
-   Any required local JavaScript, CSS, worker, WASM, or library assets.
-   `CHANGELOG.md` describing what changed.
-   `TESTING_REPORT.md` with actual tests run, results, unsupported
    cases, and known limitations.
-   `BROWSER_COMPATIBILITY.md` listing tested browsers and feature
    support.
-   `DEPLOYMENT.md` with clear manual deployment instructions suitable
    for the current hosting setup.
-   A concise explanation of any feature that could not be implemented
    fully.

Do not return only a mockup, design preview, pseudocode, or a list of
recommendations.

------------------------------------------------------------------------

## 3. Initial audit --- mandatory before implementation

Inspect all supplied source files completely.

Document:

-   Existing page structure, navigation, sections, components, styles,
    and responsive breakpoints.
-   Existing image upload and processing flow.
-   Current AI Source Check logic and its evidence sources.
-   Current EXIF/metadata cleaner logic and exact tag allowlist.
-   Existing supported image formats and actual parser/writer
    capabilities.
-   Existing libraries, versions, licenses, and whether they are loaded
    locally or remotely.
-   Existing privacy claims and whether the implementation actually
    satisfies them.
-   Current errors, misleading messages, dead controls, duplicate code,
    and performance issues.
-   Existing browser storage and cleanup behavior.
-   Current deployment assumptions.

### Known issue to specifically investigate

The current interface has shown a result similar to:

-   `Made with OpenAI (ChatGPT / DALL·E)`
-   `No selected EXIF fields found`
-   `Pixel data, SynthID and provenance markers are unchanged`

The current cleaner appears to use a limited selection of personal EXIF
tags (for example GPS, serial-number, or image-ID-related fields).
Verify this against the supplied code; do not assume the prior
description is complete.

Improve the UX so that:

-   "No selected fields found" clearly means no matching fields were
    detected in the selected cleaning scope.
-   The UI distinguishes "not present," "not inspected," "unsupported,"
    "preserved," "removed and verified," and "removal failed."
-   A clean operation that changes zero fields is not presented as a
    successful metadata removal.
-   AI metadata detection is kept separate from personal metadata
    cleaning.
-   The user can inspect exactly what was detected and what action was
    taken.

Do not infer unseen code. Report what the supplied files actually
contain.

------------------------------------------------------------------------

## 4. Product scope and confirmed decisions

  -----------------------------------------------------------------------
  Area                                Confirmed requirement
  ----------------------------------- -----------------------------------
  Upgrade scope                       Full professional / PRO upgrade

  Processing                          Browser-only; no image upload to
                                      server

  Design                              Preserve current design identity;
                                      polish UI/UX

  Interface language                  English

  Processing history                  Local to the user's browser/device

  Metadata editor                     Advanced

  File-size handling                  Smart limits based on file size,
                                      dimensions, memory, and browser
                                      capability

  Original file                       Never modify or overwrite

  GIF handling                        Both animation-preserving
                                      processing and static-image output,
                                      with user choice

  Extra features                      Batch processing, PDF report,
                                      before/after comparison, drag &
                                      drop, technical report, format
                                      conversion, metadata editor, image
                                      hash verification, history, dark
                                      mode
  -----------------------------------------------------------------------

### Supported format targets

-   JPG / JPEG
-   PNG
-   WebP
-   HEIC / HEIF
-   GIF
-   TIFF
-   BMP
-   AVIF
-   RAW camera formats

Support must be represented as a capability matrix, not as one blanket
"supported" label. For each format, declare separately:

-   File recognition
-   Preview/decoding
-   Metadata reading
-   Metadata editing
-   Metadata removal
-   Conversion
-   Animation or multi-page preservation
-   Verification

Use statuses such as `Full`, `Partial`, `Read-only`, `Preview-only`,
`Unsupported`, and `Not tested`.

A file extension or MIME type alone is not proof of file format.
Validate file signatures/magic bytes where possible. Handle mislabeled,
malformed, truncated, encrypted, and unsupported files safely.

------------------------------------------------------------------------

## 5. Application architecture

Prefer a modular architecture even if the final deployment remains a
single HTML file. Separate responsibilities into clear
modules/classes/functions:

1.  `FileIntake` --- file selection, drag/drop, validation, queue
    creation.
2.  `FormatRegistry` --- format detection and per-format capabilities.
3.  `MetadataReader` --- safe metadata extraction.
4.  `ProvenanceInspector` --- C2PA/IPTC/XMP/software provenance
    inspection.
5.  `PrivacyAnalyzer` --- personal-data classification and risk summary.
6.  `MetadataEditor` --- supported tag editing.
7.  `CleaningEngine` --- selective and comprehensive supported metadata
    removal.
8.  `ConversionEngine` --- format conversion and output options.
9.  `AnimationHandler` --- GIF frame and timing management.
10. `HashService` --- SHA-256 digest generation and comparison.
11. `VerificationEngine` --- re-open output and verify expected changes.
12. `ReportBuilder` --- on-screen, JSON/CSV if appropriate, and PDF
    reports.
13. `HistoryStore` --- local-only history.
14. `DownloadManager` --- safe downloads and ZIP bundles.
15. `WorkerManager` --- Web Worker orchestration and cancellation.
16. `UIController` --- UI state, accessibility, errors, and progress.

Use Web Workers for CPU-heavy work when practical so the main interface
remains responsive. Use transferable objects where suitable. Do not
block the main thread with large parsing, hashing, or conversion tasks.

Use maintained, browser-compatible libraries with suitable licenses.
Prefer locally bundled dependencies for a static deployment. Avoid
loading executable libraries from arbitrary CDNs at runtime. Document
dependency name, version, purpose, license, and whether it is bundled.

Do not invent APIs or claim a library can write a metadata format unless
verified from its documentation and tests.

------------------------------------------------------------------------

## 6. File intake, validation, and smart resource limits

### Input methods

-   File picker.
-   Drag-and-drop zone.
-   Multiple file selection.
-   Batch queue.
-   Clear queue and remove individual items.
-   Accessible keyboard operation.

### Validation

For every input:

-   Validate actual file signature where feasible.
-   Compare extension, MIME type, and detected format.
-   Display a clear warning for mismatches.
-   Check file size and image dimensions before expensive work.
-   Handle zero-byte, corrupted, unsupported, and malformed files.
-   Reject suspiciously large frame counts, page counts, dimensions, or
    decompression ratios where relevant.
-   Never execute embedded scripts or treat file metadata as
    instructions.

### Smart resource manager

Do not use a fixed universal maximum as the only safety measure.
Estimate workload using:

-   Input byte size.
-   Pixel dimensions.
-   Number of frames/pages.
-   Estimated decoded memory.
-   Available browser/device signals, when exposed.
-   Current queue size and concurrent task count.

Use conservative concurrency and adaptive limits. If memory signals are
unavailable, use safe fallback thresholds and ask the user to process
fewer/lower-resolution files when needed.

Show actionable errors, such as "This image may exceed the available
browser memory. Try a smaller image or process fewer files at once."

Allow cancellation. Ensure cancellation releases workers, object URLs,
buffers, temporary canvases, and other resources.

------------------------------------------------------------------------

## 7. Metadata inspection

Inspect supported metadata without altering the original.

### Metadata families

-   EXIF
-   IPTC
-   XMP
-   ICC color profiles
-   PNG chunks
-   WebP RIFF chunks
-   TIFF tags
-   HEIF/HEIC properties and metadata where supported
-   AVIF properties and metadata where supported
-   GIF comments/application extensions and animation properties where
    supported
-   C2PA Content Credentials / manifests where supported

### Metadata viewer

Provide:

-   Grouped tree view.
-   Search by tag name or value.
-   Tag name, identifier, type, and value where safe to display.
-   Source container (EXIF, XMP, IPTC, etc.).
-   Classification: personal, descriptive, technical, color-management,
    provenance, unknown.
-   Whether a value is editable/removable in the current format.
-   Clear unsupported/read-only labels.

Treat embedded values as untrusted content. Escape all values before
rendering. Avoid HTML injection, script execution, or unsafe links from
metadata.

Do not expose sensitive GPS coordinates in a public/shareable report by
default. Mask or omit them unless the user explicitly chooses to include
them.

------------------------------------------------------------------------

## 8. AI source and provenance inspection

Build an evidence-based inspector, not an unsupported AI-image
classifier.

### Inspect available evidence

-   Recognized generator/software names in metadata.
-   IPTC/XMP creator and software fields.
-   C2PA manifest and Content Credentials, if parseable.
-   Relevant provenance assertions and signer/issuer information, if
    available.
-   Known metadata patterns, clearly labeled as heuristic indicators.

### Result categories

Use precise result categories such as:

-   `AI-related metadata detected`
-   `Content Credentials detected`
-   `Known software metadata detected`
-   `No recognized AI/provenance metadata found`
-   `Metadata unavailable`
-   `Format not supported for this inspection`
-   `Inspection incomplete`

Do not use `AI-generated` as a definitive conclusion solely because a
software string is present. A metadata field can be edited, copied,
missing, or misleading.

Do not claim that a missing marker proves a human-created image. Do not
claim SynthID detection unless a real, supported verification mechanism
is integrated and tested. Ordinary EXIF/XMP inspection cannot reliably
detect SynthID.

### C2PA and provenance handling

-   Verify signatures/claims only if a suitable standards-compliant
    verifier is actually implemented and available in-browser.
-   Distinguish parsing a manifest from cryptographically validating it.
-   Display validation status, issuer, claim details, and limitations
    when available.
-   Do not invalidate or strip provenance silently.
-   If cleaning changes or removes provenance information, warn the user
    and require explicit confirmation for that action.
-   Never state that a marker was removed unless output inspection
    confirms it.

### Confidence and evidence

If using heuristic detection, show it as a heuristic and explain its
evidence. Avoid arbitrary numeric confidence scores. If a meaningful
calibrated score is not available, show `Not calibrated` rather than a
fabricated percentage.

------------------------------------------------------------------------

## 9. Privacy scanner and risk analysis

Identify privacy-relevant fields such as:

-   GPS coordinates and location details.
-   Camera/device make and model.
-   Device serial numbers where present.
-   Owner name or user comments.
-   Creator/author identity.
-   Capture date/time.
-   Software history.
-   Copyright/contact fields.
-   Embedded thumbnails that may contain old or sensitive image content.
-   Other supported personal identifiers.

Use risk levels only when their meaning is documented. Example:

-   `High`: precise location or direct personal identifier.
-   `Medium`: device, author, or capture details that may identify a
    person or routine.
-   `Low`: non-sensitive descriptive or technical details.

Explain why a field is classified at that level. Do not overstate risk
or imply that every camera model is personally identifying.

------------------------------------------------------------------------

## 10. Cleaning engine

Provide two clearly distinct modes:

### A. Selective cleaning

Allow users to choose supported metadata fields/categories to remove.
Explain dependencies and possible effects before processing.

### B. Comprehensive supported-metadata cleaning

Remove supported metadata categories according to a transparent list. Do
not imply that every byte or every possible metadata structure has been
removed.

### Requirements

-   Preserve the original file untouched.
-   Produce a new output file.
-   Preserve image pixels, dimensions, orientation, animation,
    transparency, and color profile when possible.
-   If preservation is impossible, warn before processing and explain
    the trade-off.
-   Preserve ICC profiles by default unless the user explicitly chooses
    otherwise.
-   Handle embedded thumbnails and metadata blocks carefully.
-   Do not silently remove C2PA/provenance credentials.
-   Do not silently strip unknown chunks/tags.
-   Re-read the generated output and verify each requested removal.
-   Report every requested field as `Removed and verified`,
    `Not present`, `Unsupported`, `Preserved`, or `Failed`.
-   If the output cannot be verified, do not claim success.

For JPEG, be careful with APP segments, orientation, thumbnails, ICC,
and non-metadata image data. For PNG/WebP/AVIF/HEIF/TIFF, implement
format-aware parsing/writing rather than a generic byte deletion
strategy.

------------------------------------------------------------------------

## 11. Advanced metadata editor

Implement an advanced editor for tags that can safely be written in the
relevant format.

Features:

-   Searchable metadata tree.
-   Edit supported tag values.
-   Add supported tags.
-   Delete selected supported tags.
-   Reset pending edits.
-   Validation based on tag type and format constraints.
-   Display read-only and unsupported tags.
-   Warn about invalid values and possible interoperability issues.
-   Show pending changes before export.
-   Never mutate the source file.
-   Export to a separate copy.
-   Re-read the output and verify changes.

Unknown binary tags must not be guessed or rewritten. Avoid arbitrary
free-form editing of fields whose structure is not understood.

------------------------------------------------------------------------

## 12. Image format conversion

Provide conversion among formats only where the browser and implemented
libraries genuinely support it.

Target output formats:

-   JPEG
-   PNG
-   WebP
-   AVIF, only when browser encoder support is confirmed.

Options:

-   Output format selector.
-   Quality slider for lossy formats.
-   Dimensions and file-size preview.
-   Transparency warning when converting to a format that cannot
    preserve alpha.
-   Preserve original dimensions by default.
-   Optional resize only if explicitly implemented and clearly separated
    from metadata cleaning.
-   Batch conversion.
-   Separate output download.

Conversion must not be described as lossless unless it truly is. Explain
that lossy conversion can change pixel data and remove metadata.
Preserve the original input untouched.

------------------------------------------------------------------------

## 13. GIF and animated image behavior

The owner selected **both** animation-preserving processing and
static-image output.

For GIF:

-   Offer `Preserve animation` and `Create static image` choices.
-   Preserve frame count, frame order, frame delays, loop behavior,
    transparency, and disposal behavior when the selected processing
    path supports it.
-   If a metadata operation or conversion cannot preserve animation,
    warn before proceeding.
-   For static output, let the user choose a frame or use a clearly
    labeled default frame.
-   Never silently convert an animated GIF to a static image.
-   Show a preview and relevant animation properties.
-   Re-validate the output animation where possible.

For animated WebP/AVIF or other animated formats, apply the same
principle: disclose actual support and never silently discard frames.

------------------------------------------------------------------------

## 14. Batch processing

-   Multi-file queue with per-file status.
-   Per-file format and capability summary.
-   Per-file scan, clean, convert, and verification results.
-   Progress indicator with meaningful stages.
-   Cancel individual item and cancel all.
-   Retry failed item.
-   Avoid excessive parallel processing.
-   Continue processing other files when one fails, unless the user
    cancels all.
-   Clearly identify partial batch completion.
-   ZIP export of successful outputs and reports.
-   Preserve each input file untouched.
-   Prevent duplicate output-name collisions.

Do not show a single green success state if some files failed or were
skipped.

------------------------------------------------------------------------

## 15. Before/after comparison

Show original and processed copies side by side or with a comparison
slider.

Display:

-   Visual preview.
-   Pixel dimensions.
-   File size.
-   Format.
-   Frame/page count where relevant.
-   Metadata count by category.
-   Removed, preserved, unsupported, and failed fields.
-   Hash values.

Do not infer pixel changes from file hashes. Metadata-only changes can
change the hash while the rendered pixels remain identical. If
pixel-level comparison is implemented, label the comparison method
accurately.

------------------------------------------------------------------------

## 16. SHA-256 hash and integrity verification

Use the browser's Web Crypto API (`crypto.subtle.digest`) when
available, with a documented fallback or clear unsupported status.

Generate:

-   Original input SHA-256.
-   Processed output SHA-256.
-   Hash comparison.
-   Copy-to-clipboard action.

Explain:

-   Hashes identify exact file bytes.
-   A metadata-only change changes the file hash.
-   Different hashes do not prove visible pixel differences.
-   Matching hashes indicate byte-for-byte equality, subject to the
    correctness of the implementation.

Duplicate detection may compare hashes locally. Do not upload hashes or
filenames to a server.

------------------------------------------------------------------------

## 17. Reports

### On-screen quick report

Include:

-   Input file.
-   Detected format.
-   Scan status.
-   Privacy summary.
-   AI/provenance evidence summary.
-   Cleaning outcome.
-   Warnings.

### Detailed technical report

Include:

-   Format and capability status.
-   Metadata groups inspected.
-   Detected fields and source containers.
-   User-selected actions.
-   Verified removals.
-   Preserved and unsupported fields.
-   Errors and warnings.
-   Dimensions, file size, frame/page information.
-   Hashes.
-   Processing time and tool/library versions where useful.

### PDF report

Generate locally in the browser. Include:

-   Project name and report generation time.
-   Input/output file information.
-   Summary of findings.
-   Metadata categories detected.
-   Removed and verified fields.
-   Not-present, preserved, unsupported, and failed fields.
-   AI/provenance evidence and limitations.
-   Hashes.
-   Warnings and verification status.

Do not include raw GPS coordinates, personal metadata values, or other
sensitive details by default. Provide an explicit opt-in if detailed
values are needed.

Reports must clearly state that results are limited to the metadata
structures and formats actually inspected.

------------------------------------------------------------------------

## 18. Local processing history

Use IndexedDB where appropriate, with localStorage only for small
preferences.

Store only minimal history data:

-   Timestamp.
-   Filename (allow clearing or masking).
-   Format.
-   Operation type.
-   Result status.
-   Summary counts.
-   Hashes only if needed and clearly disclosed.

Do not store original image files or full sensitive metadata in history.
Provide:

-   Search and filter.
-   View summary.
-   Download report again if the report data was intentionally retained.
-   Delete one record.
-   Clear all history.
-   Storage usage awareness.
-   Clear explanation that browser storage is local to that
    browser/profile and may be cleared by the user or browser.

Do not claim history syncs across devices.

------------------------------------------------------------------------

## 19. UI/UX and visual design

Preserve the existing TraceLess website's visual identity and
recognizable structure. Audit the current source and retain its
established typography, colors, logo treatment, spacing language, and
component style where practical.

Polish:

-   Visual hierarchy.
-   Upload zone.
-   Buttons and input states.
-   Metadata tables/tree.
-   Status badges.
-   Progress indicators.
-   Error and warning messages.
-   Empty states.
-   Responsive behavior.
-   Touch target sizes.
-   Keyboard navigation.
-   Focus states.
-   Contrast.

### Theme

-   Light mode.
-   Dark mode.
-   System preference.
-   Persist selected theme locally.
-   Maintain consistent contrast in both themes.

### Language

English interface only for this upgrade. Use concise, plain,
professional language. Avoid misleading technical jargon. Do not change
the brand name or invent brand claims.

### Accessibility

-   Semantic HTML.
-   Labels for all inputs.
-   Keyboard-accessible controls.
-   Visible focus.
-   Screen-reader announcements for progress/status changes.
-   Suitable color contrast.
-   Do not rely on color alone to communicate success/failure.
-   Respect reduced-motion preferences.

------------------------------------------------------------------------

## 20. Privacy, security, and browser constraints

### Browser-only guarantee

The image bytes and embedded metadata must remain in the browser. Audit
all network requests and dependencies. The app may load its own static
assets, but must not send image contents, metadata, hashes, or filenames
to remote services.

If external font, library, or analytics requests exist in the current
app, inspect and document them. Do not send user file data through them.
Prefer self-hosted assets.

### Safe rendering

-   Treat filenames and metadata as untrusted strings.
-   Escape text and never inject metadata through unsafe `innerHTML`.
-   Avoid evaluating metadata or embedded scripts.
-   Validate download filenames.
-   Revoke object URLs after use.
-   Limit resource usage and defend against decompression bombs.
-   Handle malformed files without crashing the entire app.
-   Do not store sensitive data in URLs, logs, or browser console
    output.

### Honest limitations

Clearly disclose browser support limitations. Some formats (especially
RAW, HEIC/HEIF, TIFF, AVIF, and complex animated formats) may need large
WASM decoders or may only support reading/previewing. Never promise
universal compatibility.

------------------------------------------------------------------------

## 21. Testing and acceptance criteria

Testing must be performed against actual files, not just mocked UI
states.

### Test corpus

Use a lawful, non-sensitive local test set containing:

-   JPEG with GPS and camera EXIF.
-   JPEG with no EXIF.
-   PNG with text chunks and transparency.
-   WebP with metadata.
-   Animated GIF with multiple frames and varied delays.
-   Static GIF.
-   TIFF with multiple pages if supported.
-   HEIC/HEIF sample if supported.
-   AVIF sample if supported.
-   At least two RAW samples from different camera families if RAW
    support is claimed.
-   Corrupt/truncated file.
-   Mislabeled extension.
-   Very large dimensions/file.
-   File with Unicode filename.
-   File with unusual metadata values.

### Functional acceptance criteria

1.  Existing working functions still work.
2.  Drag-and-drop and file picker both work.
3.  Batch processing reports each file independently.
4.  Every supported format has a truthful capability status.
5.  Unsupported formats fail gracefully with a useful explanation.
6.  Original file bytes remain unchanged; all outputs are new files.
7.  Cleaning results are verified by re-reading output.
8.  "Not present" is never confused with "removed."
9.  AI/provenance result does not claim certainty without valid
    evidence.
10. GIF animation is preserved when that mode is selected and supported.
11. Static-image mode warns and clearly identifies the selected frame.
12. PDF reports are generated locally and accurately reflect actual
    results.
13. History remains local and can be cleared.
14. Hashes are reproducible for the same exact bytes.
15. Dark mode works across all major screens.
16. Processing can be cancelled and temporary resources are released.
17. The app remains usable during large processing tasks.
18. No image or metadata is transmitted to a server or third party.
19. No dead buttons, fake progress, or placeholder results remain.
20. Mobile and desktop layouts are usable.

### Browser matrix

Test current stable versions of:

-   Chrome / Chromium desktop.
-   Edge desktop.
-   Firefox desktop.
-   Safari desktop where available.
-   Chrome on Android.
-   Safari on iOS where available.

Report actual tests, not assumed compatibility. Identify APIs
unavailable in some browsers and provide graceful fallbacks.

### Regression testing

Before completion, compare the existing website's working flows with the
updated implementation. Record any behavior that changed and why. Do not
remove features just to simplify implementation.

------------------------------------------------------------------------

## 22. Implementation workflow for Claude

Work in the following phases. After each phase, summarize changes and
run relevant tests.

### Phase 1 --- Audit and plan

-   Read all supplied source files.
-   Map existing features and dependencies.
-   Identify bugs and architecture constraints.
-   Create an implementation plan and format capability matrix.
-   Do not change the design or code until the audit is complete.

### Phase 2 --- Core foundations

-   Refactor safely if needed.
-   Implement file intake, validation, format registry, workers, memory
    management, and error handling.
-   Preserve existing working functionality.

### Phase 3 --- Metadata intelligence

-   Implement metadata reader, metadata viewer, provenance inspector,
    privacy scanner, and honest result states.

### Phase 4 --- Cleaning and editing

-   Implement selective cleaning, comprehensive supported cleaning,
    advanced metadata editing, output verification, and original-file
    protection.

### Phase 5 --- Image studio

-   Implement batch queue, comparison, conversion, GIF modes, SHA-256,
    and ZIP export.

### Phase 6 --- Reports and history

-   Implement quick report, detailed technical report, PDF generation,
    local history, and clearing controls.

### Phase 7 --- UI/UX polish

-   Preserve brand identity.
-   Improve responsive layout, dark mode, accessibility, empty states,
    errors, and progress UI.

### Phase 8 --- Test and deliver

-   Run functional, security, format, regression, and browser tests.
-   Fix discovered issues.
-   Deliver complete source files and all required documentation.

If the work is too large for one response, continue in clearly numbered
phases. Never truncate a source file or replace unfinished sections with
comments such as "rest of code unchanged." Maintain a clear list of
completed and pending work.

------------------------------------------------------------------------

## 23. Final instruction to Claude

The owner will provide the original website source file(s) alongside
this specification.

**First, inspect the supplied files and report the audit. Do not guess
about the existing code. Do not immediately replace the website with a
new template.**

Then implement the upgrade in a way that preserves the existing TraceLess
visual identity and all working features. Prioritize data safety,
browser-only processing, accurate metadata handling, and honest
reporting over feature count.

If a requested feature cannot be fully implemented in a browser-only
environment, explain exactly why, state what partial capability is
possible, and ask for approval before changing the requirement. Do not
silently introduce a server upload or paid external API.

At the end, provide the complete updated source, changelog, test report,
compatibility report, and manual deployment instructions. Clearly
separate features that are fully implemented and tested from features
that are partial, unsupported, or not tested.

**Definition of done:** The delivered application works, preserves the
existing design identity, never modifies original inputs, does not
transmit user images or metadata, verifies its own cleaning results,
reports limitations honestly, and has been tested against real sample
files.
