# Shared browser and storage source reference

This reference describes `src/shared/browser` and `src/shared/storage` at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22. These modules run in the background worker, extension pages, content scripts, and offscreen task handlers.

## Browser helpers

### `src/shared/browser/permissions.ts`

This module manages optional host permissions for the ChatGPT bridge and direct AI provider mode. It defines `AI_PROVIDER_HOST_PERMISSIONS`:

- `openai` maps to `'https://api.openai.com/*'`.
- `gemini` maps to `'https://generativelanguage.googleapis.com/*'`.
- `claude` maps to `'https://api.anthropic.com/*'`.

| Function                                      | Summary                                               | Inputs         | Outputs            | Side effects, errors, and security                                                                 |
| --------------------------------------------- | ----------------------------------------------------- | -------------- | ------------------ | -------------------------------------------------------------------------------------------------- |
| `isUnsafeDirectAiEnabled()`                   | Reads `import.meta.env.WXT_ENABLE_UNSAFE_DIRECT_AI`.  | None           | Boolean            | Returns `true` only when the flag equals `'true'`.                                                 |
| `getAiProviderHostPermission(providerId)`     | Returns the optional origin pattern for a provider.   | `AiProviderId` | Origin string      | Pure lookup into `AI_PROVIDER_HOST_PERMISSIONS`.                                                   |
| `getChatBridgeHostPermission(chatUrl?)`       | Returns the optional origin pattern for a chat URL.   | Optional URL   | Origin string      | Uses `getAiChatTargetHost()` and defaults to `'chatgpt.com'`.                                      |
| `hasChatBridgePermission(chatUrl?)`           | Checks whether the ChatGPT bridge host is granted.    | Optional URL   | `Promise<boolean>` | Calls `browser.permissions.contains()`. Returns `false` if unavailable or on error.                |
| `requestChatBridgePermission(chatUrl?)`       | Requests optional ChatGPT bridge host permission.     | Optional URL   | `Promise<boolean>` | Calls `browser.permissions.request()`. Returns `false` if unavailable and rethrows runtime errors. |
| `hasAiProviderHostPermission(providerId)`     | Checks whether the provider host is granted.          | `AiProviderId` | `Promise<boolean>` | Calls `browser.permissions.contains()`. Returns `false` if unavailable or on error.                |
| `requestAiProviderHostPermission(providerId)` | Requests optional host permission for an AI provider. | `AiProviderId` | `Promise<boolean>` | Calls `browser.permissions.request()`. Returns `false` if unavailable or on error.                 |

### `src/shared/browser/storage-client.ts`

This module wraps browser storage areas and restricts session storage access to trusted contexts.

| Function                                           | Summary                                          | Inputs               | Outputs         | Side effects, errors, and security                                                                                             |
| -------------------------------------------------- | ------------------------------------------------ | -------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `createStorageClient(storageArea)`                 | Wraps a `browser.storage.local`-compatible area. | Browser storage area | `StorageClient` | Deduplicates key arrays in `get()`. Implements `get()`, `getAll()`, `set()`, and `remove()`.                                   |
| `createBrowserStorageClient()`                     | Returns a client for `browser.storage.local`.    | None                 | `StorageClient` | Calls `createStorageClient()`.                                                                                                 |
| `createBrowserSessionStorageClient()`              | Returns a client for `browser.storage.session`.  | None                 | `StorageClient` | Calls `createStorageClient()`.                                                                                                 |
| `restrictBrowserSessionStorageToTrustedContexts()` | Limits session storage to trusted contexts.      | None                 | `Promise<void>` | Calls `browser.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`. Logs a warning if unsupported or failing. |

## Storage schema and facade

### `src/shared/storage/schema.ts`

This module defines central storage types, caps, and default values. It defines no functions. The module exports these symbols:

- `StoredNotificationPayload`
- `PendingDownloadCleanup`
- `StoredState`
- `MAX_SEEN_JOBS`, set to `500`
- `MAX_RECENT_JOBS`, set to `50`
- `DEFAULT_PROMPTS` holds one template with ID `'default_proposal'`.
- `DEFAULT_PROPOSAL_TEMPLATE`
- `DEFAULT_SETTINGS`, with `aiSystemPrompt` set to the non-exported `DEFAULT_AI_SYSTEM_PROMPT`
- `DEFAULT_STATS`
- `DEFAULT_RUNTIME_STATE`

### `src/shared/storage/storage-keys.ts`

This module defines storage key constants. It defines no functions. The module exports these symbols:

- `STORAGE_FIELDS` covers `settings`, `seenJobs`, `recentJobs`, `stats`, `trackedProjects`, `prompts`, `proposalTemplate`, `notificationsEnabled`, `runtime`, and `language`.
- `SNAPSHOT_KEYS` holds the nine persistent snapshot keys and omits `language`.
- `NOTIFICATION_KEY_PREFIX`, set to `'notification:'`
- `DOWNLOAD_CLEANUP_KEY_PREFIX`, set to `'download-cleanup:'`

### `src/shared/storage/snapshot-state.ts`

This module normalizes full stored and imported state objects.

| Function                              | Summary                                       | Inputs        | Outputs       | Side effects, errors, and security                                                      |
| ------------------------------------- | --------------------------------------------- | ------------- | ------------- | --------------------------------------------------------------------------------------- |
| `isRecord(value)`                     | Checks for a non-null object value.           | Unknown value | Boolean       | Internal type guard.                                                                    |
| `normalizeStoredStateSnapshot(value)` | Normalizes a raw snapshot record.             | Record object | `StoredState` | Sanitizes `settings` to clear `aiApiKey` and defaults `notificationsEnabled` to `true`. |
| `normalizeImportedState(value)`       | Validates and normalizes an imported payload. | Unknown value | `StoredState` | Throws `'Invalid backup payload.'` for non-object inputs.                               |

### `src/shared/storage/extension-storage.ts`

This module creates the `ExtensionStorage` facade over all storage modules. It serializes monitoring mutations through `ingestQueue` so concurrent calls to `ingestJobs()`, `rememberJobsWithoutStats()`, `mergeRecentJobs()`, and `touchLastCheck()` cannot overwrite one another.

| Function                                         | Summary                                               | Inputs                                 | Outputs                   | Side effects, errors, and security                                                                        |
| ------------------------------------------------ | ----------------------------------------------------- | -------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `jsonEqual(left, right)`                         | Compares values via `JSON.stringify()`.               | Two values                             | Boolean                   | Detects default normalization patches in `ensureDefaults()`.                                              |
| `createExtensionStorage(client?, secretClient?)` | Creates the `ExtensionStorage` facade.                | Local client and session secret client | `ExtensionStorage`        | Defaults to browser local and session storage clients.                                                    |
| `ensureDefaults()` inner                         | Migrates legacy API keys and writes missing defaults. | None                                   | `Promise<StoredState>`    | Moves any persistent `settings.aiApiKey` into session storage and writes changed keys in `SNAPSHOT_KEYS`. |
| `enqueueIngest(operation)` inner                 | Chains monitoring writes onto `ingestQueue`.          | Async operation                        | Operation result          | Keeps the queue usable even when an earlier operation rejects.                                            |
| `ingestJobs(jobs)` inner                         | Reads monitoring fields and ingests a job batch.      | `JobRecord[]`                          | `IngestedJobsResult`      | Serialized by `enqueueIngest()`.                                                                          |
| `getUnseenJobs(jobs)` inner                      | Filters incoming jobs against stored `seenJobs`.      | `JobRecord[]`                          | `JobRecord[]`             | Reads `seenJobs` directly without queuing.                                                                |
| `rememberJobsWithoutStats(jobs)` inner           | Adds job keys to `seenJobs` without stat updates.     | `JobRecord[]`                          | `Promise<string[]>`       | Serialized by `enqueueIngest()`.                                                                          |
| `mergeRecentJobs(jobs)` inner                    | Merges incoming jobs into stored `recentJobs`.        | `JobRecord[]`                          | `Promise<JobRecord[]>`    | Serialized by `enqueueIngest()`.                                                                          |
| `touchLastCheck(reason)` inner                   | Updates `lastPollingReason` and `stats.lastCheck`.    | Reason string                          | `Promise<ExtensionStats>` | Serialized by `enqueueIngest()`. Passes `skipRuntimeWrite: true` to avoid overwriting runtime state.      |

The facade also delegates settings, language, prompts, tracked projects, runtime state, notification payloads, download cleanup records, and admin messages to the modules under `src/shared/storage/modules/`.

## Storage modules

### `src/shared/storage/modules/admin-message-storage.ts`

This module stores backend admin broadcasts under `'adminMessages'`, capped at `MAX_ADMIN_MESSAGES` equal to `20`.

| Function                            | Summary                                   | Inputs          | Outputs               | Side effects                                                                                             |
| ----------------------------------- | ----------------------------------------- | --------------- | --------------------- | -------------------------------------------------------------------------------------------------------- |
| `isAdminMessage(value)`             | Validates a stored `AdminMessage`.        | Unknown value   | Boolean               | Requires string `id`, non-empty `message`, string `receivedAt`, boolean `read`, optional nullable `url`. |
| `createAdminMessageStorage(client)` | Creates the admin message storage module. | `StorageClient` | `AdminMessageStorage` | Deduplicates by `id`, prepends new messages, caps at `20`, marks all read, and clears all.               |

The module exposes `getAdminMessages()`, `storeAdminMessage(msg)`, `markAdminMessagesRead()`, and `clearAdminMessages()`.

### `src/shared/storage/modules/ai-secret-storage.ts`

This module keeps the direct AI API key in session storage under `'aiApiKeySecret'`.

| Function                        | Summary                                     | Inputs          | Outputs                 | Side effects                                                                 |
| ------------------------------- | ------------------------------------------- | --------------- | ----------------------- | ---------------------------------------------------------------------------- |
| `normalizeAiApiKey(value)`      | Trims string values and blanks other types. | Unknown value   | String                  | Pure helper.                                                                 |
| `createAiSecretStorage(client)` | Creates the AI secret storage module.       | `StorageClient` | `AiSecretStorageModule` | Removes `'aiApiKeySecret'` when setting an empty key or clearing the secret. |

### `src/shared/storage/modules/download-cleanup-storage.ts`

This module tracks pending offscreen Blob URL revocations under keys prefixed with `'download-cleanup:'` and expires records after `DOWNLOAD_CLEANUP_TTL_MS`, set to `30 * 60 * 1000` milliseconds.

| Function                                 | Summary                                              | Inputs          | Outputs                        | Side effects                                                    |
| ---------------------------------------- | ---------------------------------------------------- | --------------- | ------------------------------ | --------------------------------------------------------------- |
| `normalizePendingDownloadCleanup(value)` | Validates numeric `downloadId`, URL, name, and date. | Unknown value   | Cleanup record or `null`       | Rejects non-finite IDs and empty `objectUrl` values.            |
| `getCleanupKey(downloadId)`              | Returns `download-cleanup:<downloadId>`.             | Number          | String                         | Pure key builder.                                               |
| `createDownloadCleanupStorage(client)`   | Creates the download cleanup storage module.         | `StorageClient` | `DownloadCleanupStorageModule` | Implements store, consume, list, and TTL pruning over `client`. |

### `src/shared/storage/modules/job-storage.ts`

This module normalizes, sorts, and merges `JobRecord` entries.

| Function                                        | Summary                                                              | Inputs                   | Outputs                     | Side effects                                                                                                 |
| ----------------------------------------------- | -------------------------------------------------------------------- | ------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `stripUndefinedFields(record)`                  | Removes `undefined` keys before merging updates.                     | Object record            | Partial record              | Internal helper that avoids clobbering existing fields during merges.                                        |
| `normalizeText()` and `normalizeOptionalText()` | Normalize required and non-empty optional strings.                   | Unknown value, fallback  | String or `undefined`       | Pure helpers.                                                                                                |
| `cloneAttachments(value)`                       | Clones an attachment array.                                          | Attachment array or none | Cloned array or `undefined` | Prevents shared object mutation.                                                                             |
| `normalizeAttachments(value)`                   | Validates attachment URLs through `normalizeSupportedPlatformUrl()`. | Unknown value            | Array or `undefined`        | Drops entries without a supported platform URL.                                                              |
| `normalizeJob(value)`                           | Validates and normalizes one `JobRecord`.                            | Unknown value            | `JobRecord` or `null`       | Requires `id`, `title`, and safe URL. Rejects mismatched `platformId`. Preserves `lastInteractionAt`.        |
| `normalizeJobs(value)`                          | Filters an array through `normalizeJob()`.                           | Unknown value            | `JobRecord[]`               | Returns an empty array for non-array inputs.                                                                 |
| `getJobSortTimestamp(job)`                      | Parses `job.postedAt` using `parseJobPostedAt()`.                    | `JobRecord`              | Milliseconds or `-Infinity` | Internal sort key helper.                                                                                    |
| `sortJobs(jobs)`                                | Sorts jobs newest-first.                                             | `JobRecord[]`            | `JobRecord[]`               | Orders by `postedAt` timestamp descending, then numeric `id` descending, then `url` locale order descending. |
| `mergeJobs(existing, incoming)`                 | Merges jobs by `getJobRecordKey()`, sorts, and caps.                 | Two `JobRecord[]` arrays | `JobRecord[]`               | Caps the result at `MAX_RECENT_JOBS`, which is `50`.                                                         |

### `src/shared/storage/modules/monitoring-storage.ts`

This module manages `seenJobs`, `recentJobs`, and daily `stats`.

| Function                           | Summary                                                | Inputs           | Outputs                   | Side effects                                                                                         |
| ---------------------------------- | ------------------------------------------------------ | ---------------- | ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `normalizeStats(value)`            | Normalizes `lastCheck`, `todayCount`, and `todayDate`. | Unknown value    | `ExtensionStats`          | Defaults `todayDate` to `new Date().toDateString()`.                                                 |
| `normalizeSeenJobs(value)`         | Filters non-empty IDs and keeps the last `500`.        | Unknown value    | `string[]`                | Slices from the tail with `-MAX_SEEN_JOBS`.                                                          |
| `normalizeMonitoringFields(value)` | Normalizes `seenJobs`, `recentJobs`, and `stats`.      | Record object    | State subset              | Sorts and caps `recentJobs` to `50`.                                                                 |
| `resetDailyStats(stats)`           | Resets `todayCount` to `0` on date rollover.           | `ExtensionStats` | `ExtensionStats`          | Compares `todayDate` against `new Date().toDateString()`.                                            |
| `createMonitoringStorage(client)`  | Creates the monitoring storage module.                 | `StorageClient`  | `MonitoringStorageModule` | Writes seen jobs, recent jobs, stats, and optional runtime reason when `skipRuntimeWrite` is absent. |

### `src/shared/storage/modules/notification-payload-storage.ts`

This module stores notification click targets under `'notification:<id>'` with a 24-hour TTL set in `NOTIFICATION_PAYLOAD_TTL_MS`.

| Function                                    | Summary                                             | Inputs                | Outputs                            | Side effects                                                                                  |
| ------------------------------------------- | --------------------------------------------------- | --------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------- |
| `normalizeStoredNotificationPayload(value)` | Validates `url` and optional `jobId`.               | Unknown value         | Payload or `null`                  | Defaults missing `createdAt` to `new Date(0).toISOString()` so pruning deletes stale entries. |
| `isExpired(payload, nowMs)`                 | Checks whether `createdAt` is invalid or past 24 h. | Payload and timestamp | Boolean                            | Pure helper.                                                                                  |
| `createNotificationPayloadStorage(client)`  | Creates the notification payload storage module.    | `StorageClient`       | `NotificationPayloadStorageModule` | Implements store, remove, consume, and prune methods over `'notification:'` keys.             |

### `src/shared/storage/modules/prompt-storage.ts`

This module stores prompt templates under `prompts`. When the stored value is not an array, `normalizePrompts()` returns clones of `DEFAULT_PROMPTS`. Entries must have non-empty `id` and `title` strings.

### `src/shared/storage/modules/proposal-state-storage.ts`

This module stores pending ChatGPT bridge prompts and per-platform autofill drafts. It defines these constants:

- `PENDING_BRIDGE_PROMPT_STORAGE_KEY` is `'pendingChatGptPrompt'`.
- `PENDING_BRIDGE_PROMPT_TTL_MS` is `5 * 60 * 1000` milliseconds.
- `MAX_PENDING_BRIDGE_PROMPT_LENGTH` is `20_000` characters.
- `PLATFORM_AUTOFILL_KEYS` maps `mostaql` to `'mostaql_pending_autofill'`, `khamsat` to `'khamsat_pending_autofill'`, and `nafezly` to `'nafezly_pending_autofill'`.
- `PROPOSAL_STATE_KEYS` lists the values of `PLATFORM_AUTOFILL_KEYS`.

| Function                                            | Summary                                              | Inputs                        | Outputs                         | Side effects, errors, and security                                                     |
| --------------------------------------------------- | ---------------------------------------------------- | ----------------------------- | ------------------------------- | -------------------------------------------------------------------------------------- |
| `getPlatformAutofillStorageKey(platformId)`         | Returns the autofill storage key for a platform.     | `PlatformId`                  | String                          | Throws for unsupported platforms. `resolveAutofillKey()` delegates to it.              |
| `cloneAutofillDraft(draft)`                         | Copies all fields of an autofill draft.              | `PlatformAutofillDraft`       | `PlatformAutofillDraft`         | Pure helper.                                                                           |
| `createBridgePromptId()`                            | Generates a unique bridge prompt ID.                 | None                          | String                          | Uses `crypto.randomUUID()` with a base-36 timestamp fallback.                          |
| `normalizeBridgePromptText(value)`                  | Trims text and slices to `20_000` characters.        | Unknown value                 | String or `null`                | Returns `null` for non-string or blank input.                                          |
| `normalizePendingBridgePromptRecord(value, now?)`   | Validates ID, prompt, timestamps, host, and expiry.  | Unknown value, optional `now` | `PendingBridgePrompt` or `null` | Verifies `isAllowedAiChatHost(targetHost)` and drops expired records.                  |
| `createPendingBridgePromptRecord(prompt, options?)` | Builds a new expiring bridge prompt record.          | Prompt text, chat URL, `now`  | `PendingBridgePrompt` or `null` | Sets `expiresAt` to `now + 5 minutes`.                                                 |
| `normalizeQueuedAutofill(value, platformId)`        | Normalizes an autofill draft and legacy aliases.     | Unknown value, `PlatformId`   | Draft or `null`                 | Accepts legacy `duration` and `timestamp` aliases. Requires non-empty `projectId`.     |
| `toStoredQueuedAutofill(draft)`                     | Serializes a draft with legacy compatibility fields. | `PlatformAutofillDraft`       | Record object                   | Writes both `durationDays` and `duration`, and both `createdAt` and `timestamp`.       |
| `normalizeProposalStateBackupPatch(value)`          | Splits valid autofill drafts from keys to remove.    | Record object                 | Backup patch                    | Always schedules `pendingChatGptPrompt` for removal.                                   |
| `createProposalStateStorage(client)`                | Creates the proposal state storage module.           | `StorageClient`               | `ProposalStateStorageModule`    | Removes invalid or expired bridge prompts on read. Supports conditional clear by `id`. |

### `src/shared/storage/modules/runtime-storage.ts`

This module normalizes and persists `runtime` and `runtime.signalr`. It serializes `patchRuntimeState()` and `setSignalRState()` through an internal `writeQueue`.

| Function                            | Summary                                              | Inputs          | Outputs                | Side effects                                                                                                                   |
| ----------------------------------- | ---------------------------------------------------- | --------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `normalizeMonitoringErrors(value)`  | Keeps entries with string `message` and `failedAt`.  | Unknown value   | Error map              | Truncates each `message` to `240` characters.                                                                                  |
| `normalizeReconnectAttempt(value)`  | Clamps finite attempts to `0` or higher.             | Unknown value   | Number                 | Pure helper.                                                                                                                   |
| `resolveLegacySignalRStatus(value)` | Maps legacy `isFallbackActive: true` to `'polling'`. | Record object   | `SignalRStatus`        | Compatibility guard for older stored records.                                                                                  |
| `createIdleSignalRState(input)`     | Builds an `'idle'` `SignalRState`.                   | Partial input   | `SignalRState`         | Clears `instanceId`, `connectionId`, `reconnectAttempt`, `nextReconnectAt`, and `leaseExpiresAt`.                              |
| `normalizeSignalRState(value)`      | Normalizes every SignalR state variant.              | Unknown value   | `SignalRState`         | Always sets `serverUrl` to `DEFAULT_SIGNALR_URL`. Downgrades incomplete `'connecting'`, `'connected'`, or `'backoff'` records. |
| `normalizeRuntime(value)`           | Normalizes the full `RuntimeState` object.           | Unknown value   | `RuntimeState`         | Normalizes nested `signalr` and monitoring metadata.                                                                           |
| `createRuntimeStorage(client)`      | Creates the runtime storage module.                  | `StorageClient` | `RuntimeStorageModule` | Serializes mutations through `enqueueWrite()`.                                                                                 |

### `src/shared/storage/modules/settings-storage.ts`

This module normalizes and persists `settings`, `notificationsEnabled`, `proposalTemplate`, and `language`.

| Function                                                   | Summary                                               | Inputs                              | Outputs                 | Side effects, errors, and security                                                                                                        |
| ---------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `normalizeNonNegativeNumber()` and `normalizePercentage()` | Clamp numeric settings.                               | Unknown value, fallback             | Number                  | `normalizePercentage()` caps at `100`.                                                                                                    |
| `normalizeTimeOfDay(value, fallback)`                      | Validates 24-hour `HH:mm` strings.                    | Unknown value, fallback             | String                  | Rejects invalid hours or minutes.                                                                                                         |
| `normalizeAiExecutionMode(value)`                          | Returns `'direct'` only when build flag is `'true'`.  | Unknown value                       | `AiExecutionMode`       | Defaults to `'bridge'`.                                                                                                                   |
| `normalizeAiProvider(value)`                               | Accepts `'gemini'` or `'claude'`, else `'openai'`.    | Unknown value                       | `AiProviderId`          | Pure helper.                                                                                                                              |
| `normalizeNotificationMode(value)`                         | Accepts `'signalr'` or `'polling'`, else `'auto'`.    | Unknown value                       | `NotificationMode`      | Pure helper.                                                                                                                              |
| `normalizeMonitoredPlatforms(value)`                       | Copies supported platform boolean toggles.            | Unknown value                       | `MonitoredPlatforms`    | Keeps only `SUPPORTED_MONITORING_PLATFORM_IDS`.                                                                                           |
| `normalizeSettings(value)`                                 | Normalizes all fields of `ExtensionSettings`.         | Unknown value                       | `ExtensionSettings`     | Normalizes `aiChatUrl`, clamps `interval`, trims `aiModel` and `aiSystemPrompt`, and keeps `'ar'` or `'en'` `language`.                   |
| `getLegacySettingsApiKey(value)`                           | Reads a legacy persistent `aiApiKey` string.          | Unknown value                       | String                  | Used for migration into session storage.                                                                                                  |
| `sanitizeSettingsForPersistentStorage(settings)`           | Blanks `aiApiKey` before writing local storage.       | `ExtensionSettings`                 | `ExtensionSettings`     | Prevents persistent API key storage.                                                                                                      |
| `normalizeProposalTemplate(value)`                         | Returns string values or `DEFAULT_PROPOSAL_TEMPLATE`. | Unknown value                       | String                  | Pure helper.                                                                                                                              |
| `createSettingsStorage(client, aiSecrets?)`                | Creates the settings storage module.                  | Local client, optional secret store | `SettingsStorageModule` | Migrates legacy keys on read, writes secrets to session storage, and mirrors valid `language` to both `language` and `settings.language`. |

When `language` is absent from both `language` and `settings.language`, `getLanguage()` falls back to `detectBrowserLanguage()`.

### `src/shared/storage/modules/tracking-storage.ts`

This module stores tracked marketplace projects under `trackedProjects`. `normalizeTrackedProjects()` validates each URL via `normalizeSupportedPlatformUrl()` and derives `platformId` from the URL when possible. It also re-keys mismatched `<platform>:<id>` keys to match the resolved platform and clones attachment arrays.

## Related documentation

- [Storage and state](../../06-storage-and-state.md)
- [Privacy and security model](../../17-privacy-and-security-model.md)
- [Proposals, backup, and settings source reference](features-proposals.md)
