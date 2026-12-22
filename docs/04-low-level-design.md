# Low-level design

This document lists module contracts, browser APIs, and failure handling in Rasid as of 2026-12-22 at commit `c6bc9ec`.

## Background app composition

`createBackgroundApp()` runs once per worker startup and wires these components.

- `createExtensionStorage(storageClient, secretClient)` backed by `browser.storage.local` and `browser.storage.session`.
- `createNotificationService(storage)` with a 300 ms stagger (`NOTIFICATION_STAGGER_MS`) between individualized job notifications.
- `createOffscreenManager({ mode, documentPath: "/offscreen.html" })`, plus Firefox local ZIP handlers when `import.meta.env.CHROME` is false.
- `createAudioService(offscreen)` with concurrent playback deduplication and a fallback timer.
- `createDownloadCleanupService(storage, offscreen)`.
- `createPlatformMonitoringHtmlParser(offscreen)` and `createPlatformMonitoringAdapters(monitoringHtmlParser)`.
- `createProposalTemplateCatalog(storage)` and `createProposalGenerator(...)`, attaching `loadProviders` only when `import.meta.env.WXT_ENABLE_UNSAFE_DIRECT_AI === "true"`.
- `createSignalRManager(...)` with alarm coordination, lease rotation, and admin message deduplication.
- `createBackgroundRuntimeHandlers(...)` with `activeBridgeTabMonitors` to track ChatGPT bridge navigation listeners by tab ID.

A promise chain (`ingestionQueue`) serializes scheduled polling and realtime batches. Manual checks bypass `ingestionQueue` and share `inFlightManualScan` so concurrent button clicks reuse one run.

## Storage normalization and serialization

Storage modules normalize data on read and write.

- `normalizeSettings()` validates settings fields and clamps `interval` from 1 to 30 minutes. It forces `aiExecutionMode` to `"bridge"` unless `WXT_ENABLE_UNSAFE_DIRECT_AI === "true"`, and preserves optional `language` values `"ar"` and `"en"`.
- `normalizeJob()`, `normalizeJobs()`, `sortJobs()`, and `mergeJobs()` validate HTTPS platform URLs and retain at most 50 recent jobs. Sorting orders by parsed `postedAt` descending, then numeric ID descending, then URL descending.
- `normalizeRuntime()` and `normalizeSignalRState()` validate SignalR states and always pin `serverUrl` to `DEFAULT_SIGNALR_URL`.
- `normalizeTrackedProjects()` validates HTTPS platform URLs and rewrites mismatched qualified keys to `<platformId>:<id>`.
- `normalizePendingBridgePromptRecord()` enforces a non-empty ID, trimmed text capped at 20,000 characters, finite timestamps, an allowed ChatGPT hostname, and unexpired `expiresAt`.
- `normalizeImportedState()` wraps `normalizeStoredStateSnapshot()` for backup imports.

`createExtensionStorage()` serializes `ingestJobs()`, `rememberJobsWithoutStats()`, `mergeRecentJobs()`, and `touchLastCheck()` through `ingestQueue`. `createRuntimeStorage()` serializes `patchRuntimeState()` and `setSignalRState()` through `writeQueue`. `createTrackingStorage()` normalizes values on write but does not maintain its own queue.

Persistent `settings.aiApiKey` is always written as `""`. Legacy persistent keys move to `browser.storage.session` under `aiApiKeySecret` on read or `ensureDefaults()`.

## Runtime message contract

`BackgroundMessageRequestMap` in `src/app/background/background-messages.ts` defines 10 actions.

- `checkNow`
- `testNotification`
- `testSound`
- `updateAlarm`
- `reconnectSignalR`
- `disconnectSignalR`
- `debugFetch`
- `generateProposal`
- `openChatBridgePrompt`
- `downloadZip`

Every action has a request validator and a response validator. `registerBackgroundRuntimeMessageBus()` classifies senders and allows content scripts to call only `generateProposal`, `openChatBridgePrompt`, and `downloadZip`.

## Offscreen task contract

`OffscreenTask` in `src/features/offscreen/manager.ts` defines 5 tasks.

- `audio.play-notification`
- `downloads.create-zip-url`
- `downloads.revoke-object-url`
- `monitoring.parse-listing-html`
- `monitoring.parse-project-html`

The manager validates task envelopes, payloads, and responses on both sides of transport. In Chrome, `ensureChromeOffscreenDocument()` re-checks `hasChromeOffscreenDocument()` on error so concurrent creation calls settle cleanly.

## Monitoring contracts

Each `PlatformMonitoringAdapter` exposes these members.

- `id`
- `displayName`
- `debugProbeUrl`
- Optional `hydrationDelayMs` (Mostaql uses 3000 ms, Khamsat uses 2000 ms, and Nafezly uses 1000 ms)
- `resolveFeeds(settings)`
- `parseListingHtml(html)`
- `parseProjectHtml(html)`

`runPollingCycle()` deduplicates listing jobs by `platformId:id`, hydrates unseen candidates, and checks Khamsat publish-date freshness within 48 hours. It filters jobs before ingestion and passes stale or filtered items to `rememberJobsWithoutStats()`. Matching jobs enter `storage.ingestJobs()`, `storage.mergeRecentJobs()`, and `publishJobBatch()`.

`pruneHtmlForParsing()` strips scripts, comments, styles, SVG, media, iframes, `<noscript>`, `<link>`, and `<img>` markup before offscreen transfer. Parsers then call `parseSafeDocument()`, which runs `sanitizeHtmlForParsing()`. That sanitizer strips script tags in up to 10 passes, comments, `on*` attributes, and dangerous URL schemes (`javascript:`, `vbscript:`, `data:text/html:`).

## AI contracts

`ProposalTemplateCatalog.resolve()` returns a `ResolvedProposalTemplate` containing `id` and `aiTemplate` (`name`, optional `system`, and `user`), falling back to `default_proposal` and `DEFAULT_PROMPTS` when a template ID is missing.

`renderPromptTemplate()` builds a `NormalizedAiPrompt` containing separate `system`, `user`, and wrapped `variables` fields. It replaces forged `[[BEGIN_UNTRUSTED_...]]` or `[[END_UNTRUSTED_...]]` markers inside untrusted values with `[redacted-marker]`, wraps each field, and guards `{placeholder}` interpolation with `Object.hasOwn()`.

Direct AI provider adapters implement `AiProviderAdapter.generate()` and throw typed `AiProviderError` instances. `fetchJsonWithTimeout()` keeps a single 45-second `AbortController` active through both the network fetch and response body read.

## Browser APIs used

The extension relies on these WebExtension APIs.

| Browser API                                   | Purpose                                                                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `browser.storage.local`                       | Persistent extension state, `language`, `adminMessages`, `pendingChatGptPrompt`, autofill drafts, notification payloads, and download cleanup records. |
| `browser.storage.session`                     | Session-scoped `aiApiKeySecret` for direct AI provider mode, restricted to `TRUSTED_CONTEXTS` when supported.                                          |
| `browser.runtime.onMessage` and `sendMessage` | Background message bus and offscreen RPC.                                                                                                              |
| `browser.alarms`                              | `jobs:poll`, `signalr:health`, `signalr:lease`, and `signalr:reconnect` scheduling.                                                                    |
| `browser.notifications`                       | Individualized job, admin broadcast, and test notifications.                                                                                           |
| `browser.scripting.executeScript`             | On-demand injection of `/chatgpt-bridge.js` after host permission approval.                                                                            |
| `browser.permissions`                         | Checking and requesting optional ChatGPT and direct AI provider host permissions.                                                                      |
| `browser.tabs` and `browser.windows`          | Creating, querying, waiting on, focusing, and opening notification and ChatGPT tabs.                                                                   |
| `browser.downloads`                           | Prompted ZIP downloads and completion or interruption reconciliation.                                                                                  |
| `chrome.offscreen`                            | Chrome-only offscreen document creation.                                                                                                               |

## Failure modes

Each failure mode produces a bounded, typed, or logged response.

| Area                            | Failure handling                                                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform HTML fetch             | Returns a sanitized error reason (capped at 240 characters), treats HTTP `202` and challenge markers as failures, updates `lastMonitoringErrors`, and skips parsing empty HTML. |
| Khamsat missing or stale date   | Suppresses requests older than 48 hours via `rememberJobsWithoutStats()`. Records a Khamsat error when hydration still lacks a publish date.                                    |
| No enabled platforms            | Returns a polling `noop` result with reason `no-platforms`.                                                                                                                     |
| Quiet hours                     | Returns `kind: "suppressed"` with the suppressed count when `quietHoursEnabled` is true and start differs from end.                                                             |
| SignalR connect or close        | Schedules alarm-driven reconnect with exponential delay capped at 15 minutes, falls back to polling, and logs the redacted backend URL.                                         |
| Audio playback failure          | Resolves after a fallback timer (`maxDurationMs + 100`), isolates errors from notification delivery, and runs asynchronously for `testSound`.                                   |
| ChatGPT bridge open or inject   | Returns `permission-denied`, `unsupported`, `tab-open-failed`, or `injection-failed`. Stops the tab navigation monitor and clears the pending prompt on injection failure.      |
| Unauthorized or invalid message | Returns `{ ok: false, error: "Untrusted message sender." }` or `{ ok: false, error: "Invalid message payload." }`.                                                              |
| Invalid offscreen response      | Throws `Invalid offscreen response for <task>.`                                                                                                                                 |
| Direct AI HTTP or body error    | Throws `AiProviderError` categorized as `authentication`, `empty_output`, `network`, `provider`, `rate_limit`, `safety`, `server`, or `timeout`.                                |
| ZIP attachment or size error    | Writes an `.error.txt` entry for failed or excess attachments up to 80 files. Enforces 10 MiB per remote file and 50 MiB total entry bytes.                                     |

## Related documents

- [Runtime messaging](07-runtime-messaging.md)
- [Background runtime](08-background-runtime.md)
- [Background app source reference](reference/source/app-background.md)
