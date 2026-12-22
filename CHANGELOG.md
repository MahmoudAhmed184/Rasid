# Changelog

All notable releases for Rasid are recorded in this file. The release notes script `scripts/release-notes.mjs` extracts sections by matching `## vX.Y.Z - YYYY-MM-DD` headings.

## v1.3.1 - 2026-12-22

This maintenance and security-hardening release fixes issues found during code audits of the extension, platform parsers, dashboard, popup, monitoring pipeline, SignalR backend, and release scripts.

### Release artifacts

These files are built for the GitHub draft release:

- Chrome MV3 extension package: `rasid-v1.3.1-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.3.1-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.3.1-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Fixed and improved

The following changes shipped in `v1.3.1`:

- **Security and IPC checks.** Hardened HTML sanitization in `src/shared/dom/safe-html.ts` and added privileged sender checks in `src/app/background/background-message-bus.ts`. Validated HTTPS URLs for platforms, AI destinations, and SignalR payloads across storage and runtime handlers. Tightened proposal-state validation.
- **Storage and backup reliability.** Serialized monitoring writes through `ingestQueue` in `src/shared/storage/extension-storage.ts` and runtime updates through `writeQueue` in `src/shared/storage/modules/runtime-storage.ts`. Prevented `undefined` fields from overwriting saved job values, stabilized job sorting, re-keyed mismatched tracked project keys, and preserved backup state fields during import and export.
- **Background, SignalR, and monitoring stability.** Stopped periodic alarm starvation and prevented double fallback transitions on live SignalR leases. Preserved reconnect backoff state. Filtered jobs before ingestion, tightened Khamsat freshness checks, and reduced anti-bot challenge false positives. Hardened ChatGPT bridge tab tracking, admin message deduplication, and download cleanup reconciliation.
- **AI providers and ChatGPT bridge.** Kept fetch abort timeouts active through response body reads for OpenAI, Gemini, and Claude. Fixed OpenAI chat completion output extraction and empty Gemini response handling. Hardened prompt template lookup. Improved ChatGPT bridge lifecycle handling and response extraction.
- **Arabic parsing, localization, notifications, and downloads.** Fixed compound Arabic duration parsing, hamza-less Arabic date units, and calendar date validation. Guarded translation lookups against `Object.prototype` keys and preserved `$` replacement patterns during interpolation. Hardened audio fallback timer cleanup and isolated offscreen and notification errors. Enforced ZIP size and entry count bounds, plus dot-only archive name sanitization.
- **Platforms, content scripts, dashboard, and popup.** Re-armed content-script autofill when queued drafts change. Fixed Mostaql, Khamsat, and Nafezly HTML parsers, export limits, and injected panels. Excluded hidden prompt modal fields from dashboard settings validation and synced monitoring, bid tracker, and project states. Preserved popup button translation span IDs and footer grid layout.
- **Backend scrapers and release scripts.** Hardened backend platform scrapers, Khamsat freshness checks, `SqliteSeenJobCache` disposal, Playwright headless fallback, challenge detection, admin token comparison, startup options validation, and rate limiting. Enabled Windows shell execution for `npx` and `npm` inside release scripts.

## v1.3.0 - 2026-11-16

This release adds bilingual English and Arabic support across the popup, dashboard, notifications, and content scripts. It also lowers the background check interval to 1 minute and adapts injected Mostaql widgets to dark mode.

### Release artifacts

These files are built for the GitHub draft release:

- Chrome MV3 extension package: `rasid-v1.3.0-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.3.0-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.3.0-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Added and improved

The following changes shipped in `v1.3.0`:

- **Bilingual localization.** Added `src/shared/i18n/` with English and Arabic dictionaries. The popup and dashboard include a language switcher that updates text labels and flips document direction between left to right and right to left. Notifications format timestamps and labels in the active language.
- **Platform script localization.** Injected action buttons and proposal panels on Mostaql, Khamsat, and Nafezly translate immediately when the language changes. On Mostaql, the project action bar updates AI prompt and export button labels to match the selected language.
- **Monitoring check frequency.** Lowered the minimum and default periodic check interval to 1 minute. This shortens the wait between polling runs and SignalR fallback updates.
- **Theme support on Mostaql.** Replaced hardcoded card backgrounds and text styles in Mostaql injected widgets with CSS variables. Modal dialogs and dashboard tools adapt to light and dark modes. Buttons, spacing, and numbers use neutral borders and tabular numerals.
- **Multilingual end-to-end tests.** Added Playwright screenshot tests covering Arabic and English dashboard views.

## v1.2.1 - 2026-11-14

This maintenance release fixes Firefox and Zen Browser permission prompt loss, aligns Gecko manifest optional permissions, staggers notification delivery, and updates Mostaql branding and challenge detection.

### Release artifacts

These files are built for the GitHub draft release:

- Chrome MV3 extension package: `rasid-v1.2.1-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.2.1-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.2.1-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Added and improved

The following changes shipped in `v1.2.1`:

- **Firefox and Zen Browser permission dialog.** Removed dynamic imports inside dashboard settings click handlers to keep the transient user gesture intact. `browser.permissions.request()` can now open native prompt dialogs.
- **Manifest optional permissions.** Added `optional_permissions` for Firefox MV3 alongside `optional_host_permissions` in `wxt.config.ts`.
- **Permission error handling and validation.** Logged and propagated unexpected browser permissions API rejections instead of treating them as user denials. Added live URL validation and status text for ChatGPT host inputs.
- **Notification stagger.** Added a 300 ms stagger between notifications and trimmed notification payloads to reduce OS notification grouping.
- **Platform scraping and branding.** Updated the Mostaql dashboard widget title to Rasid. Improved anti-bot challenge page detection and added abortable delay support.

## v1.2.0 - 2026-11-14

This release improves Arabic number and duration parsing, quiet hours handling, autofill cleanup, popup link safety, and backend SQLite caching.

### Release artifacts

These files are built for the GitHub draft release:

- Chrome MV3 extension package: `rasid-v1.2.0-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.2.0-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.2.0-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Added and improved

The following changes shipped in `v1.2.0`:

- **Arabic number and duration parsing.** Added normalization for Persian and Urdu digits `[۰-۹]`, Arabic comma `،`, thousands separator `٬`, and decimal separator `٫`. Added multi-week and multi-month token parsing (`أسبوع`, `أسابيع`, `شهر`, `أشهر`).
- **Quiet hours handling.** Fixed quiet hours evaluation so identical start and end times stay inactive instead of muting notifications for all 24 hours.
- **Autofill observer cleanup.** Disconnected mutation observers and cleared polling intervals after autofill finishes.
- **Popup link safety and listener cleanup.** Guarded admin message URLs against unsafe protocols in the popup. Filtered storage change listeners and cleaned up handlers on popup unload.
- **Selector fallbacks and permission helpers.** Added array selector fallbacks with element deduplication in Nafezly. Consolidated duplicate AI host permission checks.
- **Backend storage and crawler updates.** Added a persistent SQLite seen-job cache with an in-memory fallback option, a resilient crawler engine, and modular HTTP endpoints.

## v1.1.0 - 2026-11-14

This release adds individual job notifications, refreshes the extension UI with monochrome styling, replaces the extension icons, and hardens HTML parsing.

### Release artifacts

These files are built for the GitHub draft release:

- Chrome MV3 extension package: `rasid-v1.1.0-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.1.0-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.1.0-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Added and improved

The following changes shipped in `v1.1.0`:

- **Individual job notifications.** Each job in a batch now creates its own desktop notification with its title, budget, description snippet, platform icon, and click payload. Batch chime audio still plays once per batch.
- **Monochrome UI redesign.** Updated the popup, dashboard, and injected panels on Mostaql, Khamsat, and Nafezly with monochrome styling.
- **Radar emblem icons.** Replaced the 16 px, 48 px, and 128 px extension icons with chrome radar emblems.
- **DOM and CSP hardening.** Hardened HTML parsing across all marketplace parsers against DOM XSS. Replaced inline event handlers with standard event listeners.
- **ChatGPT bridge and settings.** Fixed host permission requests and updated ChatGPT bridge and settings flows.

## v1.0.1 - 2026-08-07

This maintenance release rebrands the extension to Rasid and adds per-platform rate limiting for job hydration.

### Release artifacts

These files are built for the GitHub draft release:

- Chrome MV3 extension package: `rasid-v1.0.1-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.0.1-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.0.1-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Fixed and improved

The following changes shipped in `v1.0.1`:

- Rebranded the extension name, documentation, tests, and configuration from Freelancia (فريلانسيا) to Rasid (راصد).
- Added per-platform delays for job detail hydration to avoid request bursts during monitoring.

## v1.0.0 - 2026-06-05

Initial GitHub release for Rasid.

### Release artifacts

These files are built for the GitHub draft release:

- Chrome MV3 extension package: `rasid-v1.0.0-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.0.0-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.0.0-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Included

This initial release included the following capabilities:

- Monitoring, filtering, notifications, project tracking, and proposal drafting for Mostaql, Khamsat, and Nafezly.
- User-mediated ChatGPT bridge mode using optional ChatGPT host permissions.
- Chrome offscreen document support for local audio, DOM parsing, and ZIP Blob URL creation.
- Firefox MV3 build without the Chrome-only `offscreen` permission.
- Manual GitHub draft release workflow for maintainer review.

### Out of scope

The initial release excluded these items:

- Chrome Web Store submission.
- Firefox AMO signing and submission.
- Automated browser-store publishing credentials.
- Backend release artifacts.
