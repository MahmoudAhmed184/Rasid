# Source reference: features monitoring

This snapshot reflects commit `c6bc9ec` and package version `1.3.1` as of `2026-12-22`.

These modules run in background monitoring, popup and dashboard repositories, and marketplace content tracking.

## `src/features/monitoring/fetch-platform-html.ts`

This module fetches marketplace HTML safely, detects anti-bot challenges, merges hydrated detail fields, and runs popup source diagnostics.

### Constants and types

- `MONITORING_FETCH_TIMEOUT_MS = 15_000`.
- `PlatformFeedJobsResult` represents success with `jobs` or error with `reason`.
- `FetchHtmlOptions` accepts optional `timeoutMs` and optional `signal`.

### Functions

| Function                                                | Purpose                                                              | Inputs                      | Outputs                        | Side effects, errors, and security                                                                                          |
| ------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `isAbortLikeError(error)`                               | Detects `DOMException` values named `AbortError` or `TimeoutError`.  | unknown error               | boolean                        | Internal timeout classifier.                                                                                                |
| `sanitizeFetchError(error, timeoutMs)`                  | Converts fetch errors to bounded diagnostic strings.                 | unknown error, timeout ms   | string                         | Reports timeout duration or `'Network request failed.'` for `TypeError`. Truncates other messages to 240 characters.        |
| `createFetchTimeoutSignal(timeoutMs, externalSignal)`   | Creates a timeout abort signal linked to any external `AbortSignal`. | timeout ms, optional signal | `{ signal, cleanup }`          | Uses `AbortSignal.timeout()` when no external signal is supplied.                                                           |
| `fetchHtml(url, options)`                               | Fetches HTML without credentials and checks for challenge pages.     | URL, optional options       | `HtmlFetchResult`              | Uses `GET`, `credentials: 'omit'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`. Rejects HTTP `202` and empty HTML. |
| `mergeDefinedJobDetails(job, details)`                  | Merges defined detail fields onto a listing job record.              | job, partial details        | `JobRecord`                    | Drops `undefined`. Keeps existing non-blank strings when incoming strings are blank.                                        |
| `fetchPlatformFeedJobsResult(monitoring, url, options)` | Fetches a cache-busted feed URL and parses listing HTML.             | adapter, URL, options       | `PlatformFeedJobsResult`       | Appends `_cb=<timestamp>` and calls `monitoring.parseListingHtml()`.                                                        |
| `hydratePlatformJob(monitoring, job, options)`          | Fetches a project detail page and merges parsed fields.              | adapter, job, options       | `Promise<JobRecord>`           | Returns a shallow copy of the original job on fetch or parse failure.                                                       |
| `debugFetchMonitoringSource(monitoring)`                | Probes one adapter's `debugProbeUrl`.                                | adapter                     | `{ success, length?, error? }` | Used by popup diagnostics.                                                                                                  |
| `debugFetchMonitoringSources(monitoring)`               | Probes all passed enabled adapters in parallel.                      | adapter array               | combined diagnostics           | Returns failure when no platforms are enabled. Sums HTML lengths across successful probes.                                  |

`fetchHtml()` keeps the timeout active while calling `response.text()` and always calls `timeout.cleanup()` in `finally`.

## `src/features/monitoring/run-polling-cycle.ts`

This module runs one background or manual polling cycle, hydrates unseen jobs, applies pre-ingestion filtering, updates storage, and publishes notifications.

### Constants

| Constant                                      | Value  | Purpose                                                        |
| --------------------------------------------- | ------ | -------------------------------------------------------------- |
| `KHAMSAT_PUBLISH_FRESHNESS_HOURS`             | `48`   | Maximum age in hours for new Khamsat requests                  |
| `MANUAL_SCAN_TOTAL_BUDGET_MS`                 | `3800` | Total wall-clock budget for manual scans                       |
| `MANUAL_SCAN_FETCH_TIMEOUT_MS`                | `2000` | Per-feed fetch timeout during manual scans                     |
| `MANUAL_SCAN_HYDRATION_BUDGET_MS`             | `1500` | Hydration budget during manual scans                           |
| `MANUAL_SCAN_CONCURRENCY`                     | `4`    | Max concurrent hydration requests during manual scans          |
| `MAX_MANUAL_SCAN_SYNC_HYDRATION_PER_PLATFORM` | `4`    | Max non-Khamsat jobs hydrated synchronously in one manual scan |

### Functions

| Function                                | Purpose                                                                | Inputs                                              | Outputs                   | Side effects, errors, and security                                                                              |
| --------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `isManualMonitoringScan(reason)`        | Detects manual scan triggers.                                          | reason string                                       | boolean                   | Matches `manual`, `checknow`, `check-now`, or `scan` case-insensitively.                                        |
| `mapConcurrent(items, concurrency, fn)` | Runs an async mapper with bounded concurrency.                         | items, limit, mapper function                       | `Promise<R[]>`            | Preserves input order.                                                                                          |
| `classifyKhamsatFreshness(job, now)`    | Classifies a hydrated Khamsat request as `fresh`, `stale`, or `retry`. | job, current date                                   | freshness string          | Falls back to `job.time` only when `job.lastInteractionAt` is absent and `job.time` does not contain `'تفاعل'`. |
| `runPollingCycle(options)`              | Fetches feeds, hydrates unseen jobs, filters, stores, and notifies.    | storage, notifier, reason, adapters, optional audio | `Promise<JobBatchResult>` | Deduplicates feed jobs by merging defined fields. Records errors per adapter ID.                                |

Key cycle rules:

- Returns `noop` with `'system-disabled'` or `'no-platforms'` when monitoring or all platform feeds are disabled.
- Returns `failed` with `'fetch-failed'` when zero platforms return a successful feed response.
- Normal scans wait for each adapter's `hydrationDelayMs` between detail fetches. Manual scans apply concurrency 4 and budget cutoffs.
- During a manual scan with detail-dependent filters active, budget-skipped non-Khamsat jobs stay unseen so the next poll can hydrate them. Detail-dependent filters are `keywordsInclude`, `keywordsExclude`, `minBudget`, `minHiringRate`, `maxDuration`, and `minClientAge`.
- Khamsat jobs missing a publish date after hydration are recorded in `monitoringErrors.khamsat` and left unseen for retry.
- Calls `storage.rememberJobsWithoutStats()` for filtered-out and stale Khamsat jobs before `storage.ingestJobs(matchingJobs)`.
- Calls `storage.mergeRecentJobs(hydratedJobs)` only when `ingestJobs()` returns new jobs.

## `src/features/monitoring/process-realtime-job-batch.ts`

This module normalizes and ingests jobs pushed by the SignalR backend.

| Function                           | Purpose                                                        | Inputs                                  | Outputs                   | Side effects, errors, and security                                                             |
| ---------------------------------- | -------------------------------------------------------------- | --------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------- |
| `processRealtimeJobBatch(options)` | Normalizes, checks toggles and filters, ingests, and notifies. | jobs, storage, notifier, optional audio | `Promise<JobBatchResult>` | Returns `noop` (`'system-disabled'`) when disabled. Calls `publishJobBatch()` after ingestion. |

## `src/features/monitoring/job-batch-publisher.ts`

This module shares notification publication and quiet-hours suppression between polling and SignalR ingestion.

This module exports the types `JobBatchSource`, `JobBatchNoopReason`, `JobBatchFailedReason`, `JobNotifier`, and `JobBatchResult`.

| Function                                                                     | Purpose                                            | Inputs                                    | Outputs                   | Side effects, errors, and security                                                                   |
| ---------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `createNoopJobBatchResult(source, totalChecked, reason)`                     | Builds a `noop` result object.                     | source, count, reason                     | `JobBatchResult`          | Pure helper.                                                                                         |
| `createFailedJobBatchResult(source, totalChecked, reason, monitoringErrors)` | Builds a `failed` result with per-platform errors. | source, count, reason, error map          | `JobBatchResult`          | Pure helper.                                                                                         |
| `publishJobBatch(options)`                                                   | Suppresses or publishes notifications and sound.   | source, jobs, count, settings, flags, fns | `Promise<JobBatchResult>` | Suppresses during quiet hours. Runs `notifyJobs()` and `playNotificationSound()` with `Promise.all`. |

Sound playback errors are caught and logged via `console.warn` so they do not fail notification delivery.

## `src/features/monitoring/job-filters.ts`

This module implements pure job filtering rules and quiet-hours checks.

This module exports `JobFilterFailure`, `JobFilterRule`, `JobFilterDiagnostic`, `evaluateJobFilters`, `applyJobFilters`, and `isQuietHour`.

| Function or rule                         | Purpose                                                         | Inputs                       | Outputs               | Side effects, errors, and security                                                           |
| ---------------------------------------- | --------------------------------------------------------------- | ---------------------------- | --------------------- | -------------------------------------------------------------------------------------------- |
| `parseTerms(value)`                      | Splits comma-separated terms, trims, and lowercases them.       | string                       | string array          | Splits on both ASCII `,` and Arabic `،`.                                                     |
| `minBudgetRule`                          | Rejects jobs below `settings.minBudget`.                        | filter context               | failure or `null`     | Uses `parseBudgetCeiling()`. Skips when parsed ceiling is `<= 0`.                            |
| `minHiringRateRule`                      | Rejects clients below `settings.minHiringRate`.                 | filter context               | failure or `null`     | Skips blank text, text containing `'بعد'`, or text without ASCII, Arabic, or Persian digits. |
| `includeKeywordRule`                     | Requires at least one include term in title, description, tags. | filter context               | failure or `null`     | Case-insensitive substring check.                                                            |
| `excludeKeywordRule`                     | Rejects jobs matching any exclude term in title, desc, tags.    | filter context               | failure or `null`     | Case-insensitive substring check.                                                            |
| `maxDurationRule`                        | Rejects jobs exceeding `settings.maxDuration` days.             | filter context               | failure or `null`     | Uses `parseDurationDays()`. Skips when parsed days is `<= 0`.                                |
| `minClientAgeRule`                       | Rejects clients newer than `settings.minClientAge` days.        | filter context               | failure or `null`     | Uses `calculateArabicDateAgeDays()`. Skips when age is `< 0`.                                |
| `evaluateJobFilters(job, settings, now)` | Runs all 6 rules and collects failures.                         | job, settings, optional date | `JobFilterDiagnostic` | Pure helper.                                                                                 |
| `applyJobFilters(job, settings, now)`    | Returns `true` when all rules pass.                             | job, settings, optional date | boolean               | Pure wrapper over `evaluateJobFilters()`.                                                    |
| `isQuietHour(settings, now)`             | Tests whether `now` falls inside the quiet-hours window.        | settings, optional date      | boolean               | Rejects out-of-range hours or minutes. Returns `false` when start equals end.                |

## `src/features/monitoring/job-records.ts`

This module validates and normalizes unknown realtime job payloads into `JobRecord` objects.

| Function                     | Purpose                                                  | Inputs  | Outputs               | Side effects, errors, and security                                                                        |
| ---------------------------- | -------------------------------------------------------- | ------- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| `normalizeScalarText(value)` | Converts strings, numbers, and booleans to strings.      | unknown | string                | Returns `''` for other types.                                                                             |
| `normalizeJobRecord(value)`  | Validates required fields, safe URL, and platform match. | unknown | `JobRecord` or `null` | Uses `normalizeSupportedPlatformUrl()`. Drops mismatched `platformId`. Copies `postedAt`, `tags`, others. |

## `src/features/monitoring/repository.ts`

This module exposes monitoring overview reads and notification toggle updates for the popup and dashboard.

This module exports `MonitoringOverview`, `MonitoringRepository`, and `createMonitoringRepository`. `MonitoringRepository` defines `getOverview`, `getNotificationsEnabled`, and `setNotificationsEnabled`.

| Function                              | Purpose                                         | Inputs         | Outputs                | Side effects, errors, and security                        |
| ------------------------------------- | ----------------------------------------------- | -------------- | ---------------------- | --------------------------------------------------------- |
| `cloneRuntimeState(runtime)`          | Shallow-clones `runtime` and `runtime.signalr`. | `RuntimeState` | `RuntimeState`         | Does not deep-clone `lastMonitoringErrors`.               |
| `createMonitoringRepository(storage)` | Builds the repository over `ExtensionStorage`.  | storage facade | `MonitoringRepository` | Reads snapshot fields and toggles `notificationsEnabled`. |

## `src/features/monitoring/tracking-repository.ts`

This module manages tracked projects stored under qualified `platform:id` keys while staying compatible with legacy unqualified keys.

This module exports `TrackingRepository` and `createTrackingRepository`. `TrackingRepository` defines `list`, `get`, `isTracked`, and `toggle`.

| Function                                                            | Purpose                                                 | Inputs                    | Outputs              | Side effects, errors, and security                                                      |
| ------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------- | -------------------- | --------------------------------------------------------------------------------------- |
| `toTrackedProjectRecord(storageKey, project)`                       | Converts a stored entry into a keyed record.            | storage key, project      | record or `null`     | Returns `null` without `project.url`. Clones attachment objects.                        |
| `toStoredTrackedProject(project)`                                   | Converts a keyed record back to storage shape.          | `TrackedProjectRecord`    | `TrackedProject`     | Clones attachment objects.                                                              |
| `findTrackedProjectMatches(trackedProjects, projectId, platformId)` | Finds all entries matching a project ID and platform.   | project map, ID, platform | matches array        | Matches both qualified and legacy unqualified keys.                                     |
| `createTrackingRepository(storage)`                                 | Builds the tracking repository over `ExtensionStorage`. | storage facade            | `TrackingRepository` | `list()` prefers qualified keys on duplicates. `toggle()` removes all matching entries. |

These documents cover related monitoring details.

- [Runtime data flow](../../03-runtime-data-flow.md)
- [Background runtime](../../08-background-runtime.md)
