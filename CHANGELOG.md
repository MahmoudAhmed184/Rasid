# Changelog

## v1.3.1 - 2026-12-22

Maintenance and security-hardening release addressing findings from comprehensive codebase audits across the browser extension, platform parsers, dashboard, popup, realtime/monitoring pipeline, backend scrapers, and release tooling.

### Release artifacts

- Chrome MV3 extension package: `rasid-v1.3.1-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.3.1-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.3.1-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Fixed and improved

- **Security and IPC hardening.** Hardened HTML sanitization, enforced privileged IPC sender checks in the background message bus, validated supported HTTPS platform/AI/SignalR URLs across storage and runtime payloads, and hardened proposal-state validation.
- **Storage reliability and backup preservation.** Serialized concurrent job, runtime, and monitoring storage writes to prevent race conditions and undefined field clobbering, stabilized job sorting, and preserved backup state fields across import and export.
- **Background, realtime, and monitoring stability.** Prevented periodic alarm starvation and double fallback transitions on live SignalR leases, preserved reconnect backoff state, filtered jobs prior to ingestion, tightened Khamsat freshness checks, reduced anti-bot challenge false positives, and hardened ChatGPT bridge tab tracking, admin message deduplication, and download reconciliation.
- **AI providers, proposals, and ChatGPT bridge.** Kept fetch abort timeouts active through response body reads across OpenAI, Gemini, and Claude providers, fixed OpenAI chat completion extraction and empty Gemini response handling, hardened prompt template lookup, and improved ChatGPT bridge request lifecycle and response extraction.
- **Arabic parsing, i18n, notifications, and downloads.** Fixed compound Arabic duration parsing, hamza-less Arabic date units, and calendar date validation; guarded translation lookups against `Object.prototype` keys and preserved `$` patterns in interpolation; hardened audio fallback timer cleanup and offscreen/notification error isolation; and enforced ZIP download size/count bounds and dot-only archive name sanitization.
- **Platforms, content scripts, dashboard, and popup.** Re-armed content-script autofill on queued draft updates, fixed Mostaql, Khamsat, and Nafezly HTML parsers, export limits, and injected UI panels, excluded hidden prompt modal controls from dashboard settings validation, synced dashboard monitoring/bid-tracker/project states cleanly, and preserved popup button translation span IDs and footer grid layout.
- **Backend scrapers and release scripts.** Hardened server platform scrapers, Khamsat freshness checks, `SqliteSeenJobCache` disposal, Playwright headless fallback, challenge detection, admin token comparison, startup options validation, and rate limiting, and enabled Windows shell execution for `npx`/`npm` in release scripts.

## v1.3.0 - 2026-11-16

This release adds bilingual English and Arabic support across all extension surfaces, lowers the background check interval to 1 minute, and adapts injected Mostaql widgets to dark mode.

### Release artifacts

- Chrome MV3 extension package: `rasid-v1.3.0-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.3.0-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.3.0-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Added and improved

- **Bilingual localization.** Added an internationalization module that supports English and Arabic. The extension popup and dashboard include a language switcher that updates text labels and switches document direction between left to right and right to left in real time. Extension notifications format timestamps and localized strings using the active language.
- **Platform script localization.** Injected action buttons and proposal panels on Mostaql, Khamsat, and Nafezly translate immediately when the user changes language. On Mostaql, the project action bar updates AI prompt and export button labels to match the selected language.
- **Monitoring check frequency.** Lowered the minimum and default periodic check interval to 1 minute. This reduces the wait time between periodic job checks and SignalR fallback updates.
- **Theme support on Mostaql.** Replaced hardcoded card backgrounds and text styles in Mostaql injected widgets with CSS variables. Modal dialogs and dashboard tools adapt to light and dark theme modes. Button styles, spacing, and numbers use neutral borders and tabular numerals.
- **Multilingual end-to-end tests.** Added Playwright tests with screenshot assertions covering both Arabic and English dashboard views.

## v1.2.1 - 2026-11-14

Maintenance and bug-fix release addressing Firefox/Gecko user-gesture permission loss, manifest optional permission alignment, notification delivery staggering, and UI/scraping refinements.

### Release Artifacts

- Chrome MV3 extension package: `rasid-v1.2.1-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.2.1-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.2.1-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Added & Improved

- **Firefox & Zen Browser Permission Dialog**: Preserved the transient user activation gesture in Dashboard Settings by eliminating dynamic imports within click handlers, allowing `browser.permissions.request()` to present native prompt dialogs.
- **Manifest Optional Permissions Compatibility**: Added `optional_permissions` declarations for Gecko MV3 alongside `optional_host_permissions` in `wxt.config.ts`.
- **Permission Error Handling & Validation**: Upgraded error handling to log and propagate unexpected browser permissions API rejections, preventing unhandled exceptions from masking as intentional user denials, and added real-time URL validation and status updates for ChatGPT host inputs.
- **Notification Aggregation Prevention**: Enforced a 300ms notification stagger in Firefox builds and refined notification payloads to avoid automatic aggregation by the OS notification center.
- **Platform Scraping & UI Branding**: Updated Mostaql dashboard widget branding to Rasid and improved anti-bot challenge page detection with abortable delay support.

## v1.2.0 - 2026-11-14

Release focusing on Arabic number/duration parsing accuracy, quiet hours notification reliability, content script autofill performance optimization, popup security hardening, and backend SQLite caching.

### Release Artifacts

- Chrome MV3 extension package: `rasid-v1.2.0-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.2.0-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.2.0-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Added & Improved

- **Arabic Number & Duration Parsing**: Added normalization for Persian/Urdu digits `[۰-۹]`, Arabic comma `،` and thousands separator `٬` stripping between digits, decimal separator `٫` conversion, and multi-week/month token parsing (`أسبوع`, `أسابيع`, `شهر`, `أشهر`).
- **Monitoring & Quiet Hours Reliability**: Fixed quiet hours notification filtering so matching start and end times evaluate to inactive rather than muting notifications 24/7.
- **Autofill Performance Optimization**: Resolved lifecycle leaks in content script autofill by permanently disconnecting mutation observers and terminating interval polling after successful autofill.
- **Security & Lifecycle Hardening**: Guarded admin message URLs against unsafe protocol injection in popup, filtered storage change listeners, and ensured full cleanup on popup unload.
- **Platform Selectors & Permission Deduplication**: Added array selector query fallback support with element deduplication in Nafezly, and consolidated duplicate AI host permission logic.
- **Backend Infrastructure**: Added persistent SQLite seen-job cache with configurable fallback, resilient crawler engine, and modularized endpoints.

## v1.1.0 - 2026-11-14

Feature release introducing individualized job notifications, modernized monochrome UI design, and platform stability fixes.

### Release Artifacts

- Chrome MV3 extension package: `rasid-v1.1.0-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.1.0-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.1.0-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Added & Improved

- **Individual Job Notifications**: Batch job notifications now spawn independent desktop notifications for every project with dedicated title, budget, description snippet, platform icon, and click-through payload, while keeping chime audio to once per batch.
- **Modernized Monochrome UI**: Completely overhauled popup, dashboard, and content script injected panels (Mostaql, Khamsat, Nafezly) with sleek, modern Vercel-inspired monochrome styling.
- **New Chrome Radar Branding**: Updated extension icons with modern chrome radar emblems across all sizes (16px, 48px, 128px).
- **DOM & CSP Hardening**: Secured HTML parsing against DOM XSS across all marketplace parsers and replaced inline event handlers with standards-compliant event listeners.
- **ChatGPT Bridge & Settings**: Fixed host permission requesting and improved ChatGPT bridge and settings workflows.

## v1.0.1 - 2026-08-07

Maintenance release with rebranding updates and monitoring stability improvements.

### Release Artifacts

- Chrome MV3 extension package: `rasid-v1.0.1-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.0.1-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.0.1-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Fixed & Improved

- Rebranded extension name, documentation, tests, and configuration from Freelancia (فريلانسيا) to Rasid (راصد).
- Implemented per-platform rate limiting for job hydration to prevent request bursts and rate limits during monitoring.

## v1.0.0 - 2026-06-05

Initial GitHub release for Rasid.

### Release Artifacts

- Chrome MV3 extension package: `rasid-v1.0.0-chrome-mv3.zip`.
- Firefox MV3 extension package: `rasid-v1.0.0-firefox-mv3.zip`.
- Firefox review source package: `rasid-v1.0.0-firefox-sources.zip`.
- SHA-256 checksum manifest: `SHA256SUMS.txt`.
- Build and manifest evidence: `release-evidence.json`.

### Included

- Monitoring, filtering, notifications, project tracking, and proposal drafting for Mostaql, Khamsat, and Nafezly.
- User-mediated ChatGPT bridge mode through optional ChatGPT host permissions.
- Chrome offscreen support for local audio, DOM parsing, and ZIP Blob URL tasks.
- Firefox MV3 build without Chrome-only offscreen permission.
- Manual GitHub-only draft release workflow for maintainer approval.

### Out Of Scope

- Chrome Web Store submission.
- Firefox AMO signing or submission.
- Automated browser-store publishing credentials.
- Backend release artifacts.
