# Storage and state

This reference documents all extension storage areas, keys, schemas, normalizers, backup behavior, and write serialization as of 2026-12-22 at commit `c6bc9ec`.

## Storage areas

Rasid uses `browser.storage.local` for persistent state and `browser.storage.session` for direct-mode API keys.

| Area                                   | Keys                                                                                                                                                                                  | Purpose                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `browser.storage.local` snapshot keys  | `settings`, `seenJobs`, `recentJobs`, `stats`, `trackedProjects`, `prompts`, `proposalTemplate`, `notificationsEnabled`, `runtime`                                                    | Core persistent state listed in `SNAPSHOT_KEYS`.                                                                                             |
| `browser.storage.local` auxiliary keys | `language`, `pendingChatGptPrompt`, `mostaql_pending_autofill`, `khamsat_pending_autofill`, `nafezly_pending_autofill`, `notification:<id>`, `download-cleanup:<id>`, `adminMessages` | Active language, ChatGPT bridge prompts, queued autofill drafts, notification click payloads, ZIP cleanup records, and developer broadcasts. |
| `browser.storage.session`              | `aiApiKeySecret`                                                                                                                                                                      | Session-scoped API key used only in direct AI provider mode.                                                                                 |

At startup, `restrictBrowserSessionStorageToTrustedContexts()` calls `browser.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })` to block content script access where the browser supports that method.

## Persistent snapshot schema

`StoredState` in `src/shared/storage/schema.ts` defines the core state object. `language` is declared as an optional field on `StoredState` and listed in `STORAGE_FIELDS`, but it is not included in `SNAPSHOT_KEYS`.

| Field                  | Normalizer                                                   | Bounds and notes                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings`             | `normalizeSettings()`                                        | Passed through `sanitizeSettingsForPersistentStorage()` so `aiApiKey` is stored as `""`.                                                                        |
| `seenJobs`             | `normalizeSeenJobs()`                                        | Retains the last `MAX_SEEN_JOBS` (`500`) unique keys.                                                                                                           |
| `recentJobs`           | `normalizeJobs()` and `sortJobs()`                           | Validates HTTPS platform URLs, sorts by `postedAt` descending then numeric ID descending then URL descending, and retains `MAX_RECENT_JOBS` (`50`).             |
| `stats`                | `normalizeStats()`                                           | Stores `lastCheck`, `todayCount`, and `todayDate`, resetting daily when `todayDate` changes.                                                                    |
| `trackedProjects`      | `normalizeTrackedProjects()`                                 | Requires valid HTTPS platform URLs and rewrites mismatched qualified keys to `<platformId>:<id>`.                                                               |
| `prompts`              | `normalizePrompts()`                                         | Filters out prompts missing `id` or `title` and falls back to `DEFAULT_PROMPTS` when the value is not an array.                                                 |
| `proposalTemplate`     | `normalizeProposalTemplate()`                                | Falls back to `DEFAULT_PROPOSAL_TEMPLATE` when the value is not a string.                                                                                       |
| `notificationsEnabled` | `value.notificationsEnabled !== false`                       | Boolean fallback in `normalizeStoredStateSnapshot()`.                                                                                                           |
| `runtime`              | `normalizeRuntime()`                                         | Normalizes `signalr` state via `normalizeSignalRState()`, truncates monitoring error messages to 240 characters, and pins `serverUrl` to `DEFAULT_SIGNALR_URL`. |
| `language`             | `getLanguage()` and `setLanguage()` in `settings-storage.ts` | Accepts `"ar"` or `"en"`. Falls back to `settings.language`, then `detectBrowserLanguage()`.                                                                    |

## Write serialization

Two storage modules serialize concurrent read-modify-write operations using internal promise chains.

- `createExtensionStorage()` in `src/shared/storage/extension-storage.ts` runs `ingestJobs()`, `rememberJobsWithoutStats()`, `mergeRecentJobs()`, and `touchLastCheck()` through `ingestQueue`. Inside `touchLastCheck()`, it updates `lastPollingReason` through `runtimeStorage.patchRuntimeState()` and passes `{ skipRuntimeWrite: true }` to `monitoringStorage.touchLastCheck()`.
- `createRuntimeStorage()` in `src/shared/storage/modules/runtime-storage.ts` runs `patchRuntimeState()` and `setSignalRState()` through `writeQueue`.

`createTrackingStorage()`, `createSettingsStorage()`, `createPromptStorage()`, and `createAdminMessageStorage()` normalize reads and writes without their own promise queues.

## Settings normalization rules

`normalizeSettings()` in `src/shared/storage/modules/settings-storage.ts` enforces these defaults and constraints.

- `interval` defaults to `1` minute and is clamped from `1` to `30` minutes using `Math.trunc()`.
- `monitoredPlatforms` preserves boolean flags only for `mostaql`, `khamsat`, and `nafezly`.
- `notificationMode` accepts `"auto"`, `"signalr"`, or `"polling"`, defaulting to `"auto"`.
- `aiExecutionMode` accepts `"direct"` only when `WXT_ENABLE_UNSAFE_DIRECT_AI === "true"`. Otherwise it resets to `"bridge"`.
- `aiProvider` accepts `"openai"`, `"gemini"`, or `"claude"`, defaulting to `"openai"`.
- `aiChatUrl` is normalized to HTTPS on `chatgpt.com` or `chat.openai.com`, stripping credentials and hashes.
- `minHiringRate` is clamped from `0` to `100`. `minBudget`, `maxDuration`, and `minClientAge` are clamped to `0` or higher.
- `quietHoursStart` and `quietHoursEnd` must match 24-hour `HH:MM` format, defaulting to `"00:00"`.
- `aiApiKey` is migrated to `browser.storage.session` on read or `ensureDefaults()` and written as `""` in persistent storage.
- `language` is persisted on `settings` when set to `"ar"` or `"en"`, and synced to the top-level `language` key by `setLanguage()` and `updateSettings()`.

## Backup export and import

`createBackupRepository()` in `src/features/backup/repository.ts` handles JSON backups.

`exportAll()` performs these steps.

- Reads `BACKUP_KEYS` (`SNAPSHOT_KEYS`, `language`, and `PROPOSAL_STATE_KEYS`).
- Adds `schemaVersion: 1` and an ISO `exportedAt` timestamp.
- Normalizes core state through `normalizeStoredStateSnapshot()`.
- Includes `language` when stored at the top level or on `settings`.
- Includes valid queued autofill drafts from `normalizeProposalStateBackupPatch()`.
- Omits `pendingChatGptPrompt`, `adminMessages`, and `aiApiKeySecret`.

`importAll()` performs these steps.

- Rejects non-objects, unsupported `schemaVersion` values (anything other than `1` or `"1"`), and payloads lacking recognized keys from `BACKUP_CONTENT_KEYS`.
- Normalizes imported state through `normalizeImportedState()`.
- Drops `runtime` from the written object so imported backups do not overwrite live SignalR or monitoring state.
- Removes `pendingChatGptPrompt` and any invalid autofill keys.
- Restores `language` to both top-level `language` and `settings.language` when valid.
- Clears `aiApiKeySecret` from `browser.storage.session` when `aiSecrets` is supplied.

The dashboard validates and previews imports before calling `importAll()`, and saves exports as `rasid_backup_<YYYY-MM-DD>.json`.

## Auxiliary key retention

Each auxiliary storage module bounds lifetime or count.

| Key pattern             | Storage module                    | Retention and rules                                                                                                                                  |
| ----------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `adminMessages`         | `admin-message-storage.ts`        | Prepends new items, deduplicates by `id`, retains at most `20` items, marks all read on popup dismissal, and stays outside backups.                  |
| `pendingChatGptPrompt`  | `proposal-state-storage.ts`       | Expires after 5 minutes, caps prompt text at 20,000 characters, requires an allowed ChatGPT host, and clears after injection or matching-ID removal. |
| `*_pending_autofill`    | `proposal-state-storage.ts`       | Stores per-platform drafts for `mostaql`, `khamsat`, and `nafezly`. Content scripts discard drafts older than 5 minutes.                             |
| `notification:<id>`     | `notification-payload-storage.ts` | Expires after 24 hours. Pruned when notification handlers register, removed on close, and consumed on click.                                         |
| `download-cleanup:<id>` | `download-cleanup-storage.ts`     | Expires after 30 minutes. Reconciled immediately after `downloadZip`, on download state change, and on background startup.                           |

## Security and privacy notes

- This codebase does not encrypt values written to `browser.storage.local` or `browser.storage.session`.
- Backups exclude session AI API keys, pending ChatGPT bridge prompts, and `adminMessages`.
- Imported legacy `aiApiKey` values are stripped before persistent writes.
- Notification click URLs and tracked project URLs must use HTTPS on `mostaql.com`, `khamsat.com`, or `nafezly.com`.

## Related documents

- [Privacy and security model](17-privacy-and-security-model.md)
- [Browser storage source reference](reference/source/shared-browser-storage.md)
