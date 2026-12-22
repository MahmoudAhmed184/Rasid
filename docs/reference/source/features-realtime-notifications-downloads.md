# Realtime, notifications, downloads, and offscreen source reference

This reference describes `src/features/realtime`, `src/features/notifications`, `src/features/downloads`, `src/features/offscreen`, and `src/app/offscreen/bootstrap-offscreen.ts` at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22. These modules run in the background worker, the Chrome offscreen document, or the Firefox local task path.

## Realtime

### `src/features/realtime/constants.ts`

This module defines SignalR alarm names and timing constants. It defines no functions. The module exports these symbols:

- `DEFAULT_SIGNALR_URL`, re-exported from `src/entities/runtime/signalr.ts` with value `'https://rasid.runasp.net/jobNotificationHub'`
- `SIGNALR_HEALTH_INTERVAL_MINUTES` is `1`
- `SIGNALR_LEASE_WINDOW_MS` is `4.5 * 60 * 1000`
- `SIGNALR_LEASE_WINDOW_MINUTES` is `4.5`
- `SIGNALR_RECONNECT_DELAY_MINUTES` is `1`
- `ALARM_NAMES` maps `jobPolling` to `'jobs:poll'`, `signalrHealth` to `'signalr:health'`, `signalrLease` to `'signalr:lease'`, and `signalrReconnect` to `'signalr:reconnect'`

### `src/features/realtime/signalr-reducer.ts`

This module holds the SignalR state machine and desired-transport logic. It defines `MAX_RECONNECT_DELAY_MINUTES` as `15`.

| Function                                      | Summary                                                   | Inputs                        | Outputs             | Side effects, errors, and security                                                                                                                  |
| --------------------------------------------- | --------------------------------------------------------- | ----------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolveServerUrl(...args)`                   | Returns the packaged SignalR hub URL.                     | Ignored arguments             | String              | Always returns `DEFAULT_SIGNALR_URL`.                                                                                                               |
| `resolveDesiredTransport(settings)`           | Chooses `'disabled'`, `'polling'`, or `'signalr'`.        | `ExtensionSettings`           | `DesiredTransport`  | Returns `'disabled'` when `systemEnabled` is `false`. Returns `'polling'` when no SignalR platform is enabled or `notificationMode` is `'polling'`. |
| `computeReconnectDelayMinutes(attempt)`       | Computes exponential reconnect backoff in minutes.        | Attempt number                | Number              | Uses `1 * 2 ** Math.max(attempt - 1, 0)` clamped between `1` and `15` minutes.                                                                      |
| `reduceSignalRState(current, event, context)` | Applies one `SignalREvent` and returns state plus alarms. | Current state, event, context | `SignalRTransition` | Pure reducer with no side effects. The caller executes returned alarm effects.                                                                      |

The reducer handles these event types:

- `ENTER_IDLE`
- `ENTER_POLLING`
- `ENTER_SUSPENDED`
- `ENTER_CONNECTING`
- `ENTER_CONNECTED`
- `REFRESH_LEASE`
- `SCHEDULE_RECONNECT`

### `src/features/realtime/signalr-effects.ts`

This module converts reducer alarm effects into `browser.alarms` calls.

| Function                                                           | Summary                                               | Inputs              | Outputs         | Side effects, errors, and security                                                                                                             |
| ------------------------------------------------------------------ | ----------------------------------------------------- | ------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `createRecurringSignalREffects(desiredTransport, pollingInterval)` | Returns recurring alarm effects for a transport mode. | Transport, interval | Effect array    | Clears all four alarms when `'disabled'`. Clears SignalR alarms when `'polling'`. Schedules `jobs:poll` and `signalr:health` when `'signalr'`. |
| `executeSignalREffects(effects)`                                   | Applies alarm clear and create effects.               | Effect array        | `Promise<void>` | Skips recreating a periodic alarm if `browser.alarms.get()` already reports the same `periodInMinutes`.                                        |

### `src/features/realtime/signalr-manager.ts`

This module owns the `@microsoft/signalr` `HubConnection` lifecycle, lease rotation, and polling fallback.

| Function                                                       | Summary                                                                  | Inputs                                 | Outputs                 | Side effects, errors, and security                                                                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `isAdminMessagePayload(value)`                                 | Type guard for inbound `AdminMessageReceived` payloads.                  | Unknown value                          | Boolean                 | Requires string `id`, non-empty string `message`, string `createdAt`, and optional nullable string `url`.                                      |
| `safeErrorLabel(error)`                                        | Returns `error.name` or `'runtime-error'`.                               | Unknown value                          | String                  | Prevents logging full error messages in close and failure logs.                                                                                |
| `isDue(dateText, nowValue)`                                    | Reports whether a scheduled timestamp is due.                            | ISO string or `null`, `Date`           | Boolean                 | Treats missing or unparseable timestamps as due.                                                                                               |
| `createSignalRManager(options)`                                | Creates a `SignalRManager` instance with a random `workerInstanceId`.    | Storage, callbacks, logger, clock      | `SignalRManager`        | Owns the live `HubConnection`, revision counter, `WeakSet` of intentional closes, and shared bootstrap promise.                                |
| `applySignalRTransition(current, event)` inner                 | Runs `reduceSignalRState()`, executes alarm effects, and persists state. | `SignalRState`, `SignalREvent`         | `Promise<SignalRState>` | Writes `runtime.signalr` through `storage.setSignalRState()`.                                                                                  |
| `syncRecurringAlarms(settings)` inner                          | Reconciles recurring alarms for the desired transport.                   | `ExtensionSettings`                    | `DesiredTransport`      | Calls `executeSignalREffects()`.                                                                                                               |
| `stopConnection(event)` inner                                  | Clears the active connection, increments revision, stops, and persists.  | Idle, polling, or suspended event      | `Promise<void>`         | Tracks the stopping socket in `intentionallyClosing` so `onclose` ignores expected closes.                                                     |
| `refreshLeaseFromEvent(boundConnection, serverUrl)` inner      | Extends the lease window after an inbound job batch.                     | `HubConnection`, server URL            | `Promise<void>`         | Aborts if `boundConnection` is no longer the active connection.                                                                                |
| `scheduleReconnect(reason, config?)` inner                     | Schedules a reconnect alarm with backoff or explicit delay.              | Reason and optional config             | `Promise<void>`         | Exits early if desired transport is not `'signalr'`. Defaults to `'backoff'` status.                                                           |
| `healSuspendedLiveSession(reason)` inner                       | Moves expired or prior-worker live sessions into `'suspended'`.          | Reason string                          | Reason or `null`        | Checks lease expiry and `signalr.instanceId !== workerInstanceId`.                                                                             |
| `normalizeEnvelope(payload)` inner                             | Normalizes a hub job envelope or raw array.                              | Unknown value                          | `JobRecord[]`           | Drops invalid or unsupported job records via `normalizeJobRecord()`.                                                                           |
| `handleInboundJobs(boundConnection, serverUrl, payload)` inner | Processes `NewJobsDetected` payloads.                                    | Connection, URL, payload               | `Promise<void>`         | Ignores stale connections. Refreshes lease, then invokes `onJobsReceived()`.                                                                   |
| `handleUnexpectedClose(serverUrl, error)` inner                | Handles unintentional disconnects.                                       | URL and error                          | `Promise<void>`         | Schedules reconnect, triggers polling fallback, and logs the redacted URL plus safe error label.                                               |
| `bindHandlers(boundConnection, serverUrl)` inner               | Subscribes to `NewJobsDetected`, `AdminMessageReceived`, and `onclose`.  | Connection and URL                     | Void                    | Ignores events from stale connections and invalid admin payloads.                                                                              |
| `isManuallyDisconnected(signalr)` inner                        | Detects manual disconnects stored in runtime state.                      | `SignalRState`                         | Boolean                 | True when `status` is `'polling'`, `nextReconnectAt` is `null`, and `lastDisconnectReason` starts with `'manual'`.                             |
| `connectLiveTransport(reason)` inner                           | Starts a SignalR connection with WebSockets, SSE, and Long Polling.      | Reason string                          | `Promise<void>`         | Sets `serverTimeoutInMilliseconds` to `120000` and `keepAliveIntervalInMilliseconds` to `15000`. Respects manual disconnect and backoff times. |
| `ensureDisabledState(reason)` inner                            | Stops any socket and enters `'idle'`.                                    | Reason string                          | `Promise<void>`         | Calls `stopConnection()`.                                                                                                                      |
| `ensurePollingMode(reason)` inner                              | Stops any socket and enters `'polling'` with cleared reconnect fields.   | Reason string                          | `Promise<void>`         | Calls `stopConnection()`.                                                                                                                      |
| `bootstrapInternal(reason?, bootstrapOptions?)` inner          | Ensures defaults, syncs alarms, heals stale sessions, and connects.      | Optional reason and `skipConnect` flag | `Promise<void>`         | Deduplicates concurrent calls via `bootstrapPromise`. Skips connect when `skipConnect` is `true`.                                              |
| `handleJobPollingAlarm()` inner                                | Runs fallback polling on `jobs:poll`.                                    | None                                   | `Promise<void>`         | Polls when in polling or fallback state, or when no live connection exists.                                                                    |
| `handleHealthAlarm()` inner                                    | Validates lease and socket state on `signalr:health`.                    | None                                   | `Promise<void>`         | Respects manual disconnects and pending backoff windows. Rotates out if lease expired or socket is missing.                                    |
| `handleLeaseAlarm()` inner                                     | Rotates off the live socket on `signalr:lease`.                          | None                                   | `Promise<void>`         | Enters `'polling'`, runs fallback polling, and schedules reconnect in 1 minute with `attempt: 0`.                                              |
| `handleAlarm(alarm)`                                           | Dispatches a browser alarm to the matching handler.                      | Browser alarm                          | `Promise<boolean>`      | Sets `skipConnect: true` for `signalr:lease`. Returns `false` for unknown alarm names.                                                         |
| `bootstrap(reason?)`                                           | Public wrapper for `bootstrapInternal()`.                                | Optional reason                        | `Promise<void>`         | Defaults `reason` to `'worker-start'`.                                                                                                         |
| `reconnect(reason?)`                                           | Stops the active socket and reconnects immediately.                      | Optional reason                        | `Promise<void>`         | Defaults `reason` to `'manual-reconnect'`.                                                                                                     |
| `disconnect(reason?)`                                          | Stops the active socket and persists manual polling mode.                | Optional reason                        | `Promise<void>`         | Defaults `reason` to `'manual-disconnect'`.                                                                                                    |

## Notifications

### `src/features/notifications/service.ts`

This module creates localized browser notifications and manages their click payloads. It defines these constants:

- `NOTIFICATION_ALLOWED_HOSTS` is `['mostaql.com', 'khamsat.com', 'nafezly.com']`.
- `NOTIFICATION_STAGGER_MS` is `300`, exported for staggered batch delivery.
- Job notification IDs start with `rasid-`.
- Admin notification IDs start with `rasid-admin-`.
- Test notification IDs start with `rasid-test-`.

| Function                                       | Summary                                                         | Inputs                                        | Outputs                      | Side effects, errors, and security                                                                                                                           |
| ---------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `normalizeNotificationUrl(value)`              | Validates and normalizes a notification target URL.             | URL string                                    | URL string or `null`         | Requires `https:` and an exact or subdomain match in `NOTIFICATION_ALLOWED_HOSTS`. Strips credentials and hash.                                              |
| `resolveNotificationPlatformId(job)`           | Resolves a job's platform ID from the record or URL.            | Job with `platformId` and `url`               | `PlatformId` or `undefined`  | Falls back to `inferSupportedPlatformIdFromUrl()`.                                                                                                           |
| `getNotificationIcon(platformId)`              | Returns the extension icon URL for a platform.                  | `PlatformId` or `undefined`                   | URL string                   | Uses `/platforms/Mostql.png`, `/platforms/Khamsat.png`, `/platforms/Nafezly.png`, or `/icons/icon128.png`.                                                   |
| `buildNotificationOptions(options)`            | Builds browser-specific `NotificationCreateOptions`.            | Icon, title, message, context, buttons, flags | Notification options         | Omits `contextMessage`, `buttons`, `priority`, and `requireInteraction` in Firefox. Defaults `priority` to `2` and `requireInteraction` to `true` elsewhere. |
| `buildJobNotificationBody(job)`                | Builds localized notification title, message, and platform ID.  | `JobRecord`                                   | Title, message, `platformId` | Reads active language strings via `t()`. Truncates descriptions to 100 characters with `...`.                                                                |
| `createNotificationService(storage, options?)` | Creates a `NotificationService` with configurable `staggerMs`.  | `ExtensionStorage`, optional `staggerMs`      | `NotificationService`        | Defaults `staggerMs` to `300`. Registers click, close, and non-Firefox button-click listeners once. Prunes stale payloads during registration.               |
| `syncLanguage()` inner                         | Syncs the `i18n` module language from storage before display.   | None                                          | `Promise<void>`              | Ignores storage errors and keeps the current language.                                                                                                       |
| `showJobsNotification(jobs)` inner             | Stores click payloads and shows notifications for each job.     | `JobRecord[]`                                 | `Promise<string[]>`          | Delays job at index `i > 0` by `i * staggerMs` milliseconds. Removes the stored payload if `browser.notifications.create()` throws.                          |
| `showAdminMessageNotification(msg)` inner      | Stores an optional URL payload and shows an admin notification. | `AdminMessage`                                | `Promise<string>`            | Uses the default extension icon and adds an open-link button outside Firefox when a valid URL exists.                                                        |
| `showTestNotification()` inner                 | Creates a test notification pointing to Mostaql projects.       | None                                          | `Promise<string>`            | Uses `https://mostaql.com/projects` and `jobId: 'test-job'`.                                                                                                 |

### `src/features/notifications/audio-service.ts`

This module synthesizes the two-tone notification sound through Web Audio and registers its offscreen task handler.

| Function                                                 | Summary                                                       | Inputs                            | Outputs                    | Side effects, errors, and security                                                                                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getAudioContextCtor()`                                  | Returns `globalThis.AudioContext`.                            | None                              | Constructor or `undefined` | Feature detection helper.                                                                                                                                       |
| `playTone(audioContext, frequency, startTime, duration)` | Plays one sine wave with exponential gain ramp.               | Context, frequency, start, length | `OscillatorNode`           | Starts gain at `0.3` and ramps to `0.01`.                                                                                                                       |
| `playSequence(steps)`                                    | Plays tone steps and closes the audio context.                | Array of tone steps               | `Promise<void>`            | Throws when `AudioContext` is absent. Uses a fallback timer at `maxDurationMs + 100` milliseconds with minimum `350` milliseconds. Closes context in `finally`. |
| `playNotificationAudioDirect()`                          | Plays the deduplicated two-tone Rasid alert sound.            | None                              | `Promise<void>`            | Plays `800` Hz for `0.15` s at `0` s and `1000` Hz for `0.15` s at `0.2` s. Reuses `activeDirectPlayback` while running.                                        |
| `createAudioService(offscreen)`                          | Registers the local audio task and returns an `AudioService`. | `OffscreenManager`                | `AudioService`             | Deduplicates concurrent requests with `activeNotificationRequest`.                                                                                              |

## Downloads

### `src/features/downloads/download-cleanup-service.ts`

This module tracks offscreen Blob URLs until downloads finish, fail, or expire.

| Function                                           | Summary                                                    | Inputs                  | Outputs                  | Side effects, errors, and security                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------- | ----------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `revokeOffscreenObjectUrl(offscreen, objectUrl)`   | Sends `downloads.revoke-object-url` to the offscreen host. | `OffscreenManager`, URL | `Promise<void>`          | Logs warnings when revocation fails.                                                                       |
| `isTerminalDownloadState(item)`                    | Checks whether a download is missing, complete, or failed. | Download item or none   | Boolean                  | Treats `undefined`, `'complete'`, and `'interrupted'` as terminal.                                         |
| `createDownloadCleanupService(storage, offscreen)` | Creates a `DownloadCleanupService`.                        | Storage, offscreen      | `DownloadCleanupService` | Registers `browser.downloads.onChanged`, persists pending records, and reconciles expired or terminal IDs. |
| `consumeAndCleanup(downloadId)` inner              | Removes the stored record and revokes its Blob URL.        | Download ID             | `Promise<void>`          | Removes the record before invoking revocation.                                                             |

### `src/features/downloads/zip-downloads.ts`

This module creates bounded store-only ZIP32 archives and manages their Blob URLs. It defines these constants:

- `ZIP_MIME_TYPE` is `'application/zip'`.
- `MAX_ZIP32_VALUE` is `0xffffffff`.
- `MAX_ZIP32_ENTRIES` is `0xffff`.
- `MAX_ZIP_ENTRIES` is `80`.
- `MAX_REMOTE_FILE_BYTES` is `10 * 1024 * 1024` bytes.
- `MAX_TOTAL_ENTRY_BYTES` is `50 * 1024 * 1024` bytes.
- `REMOTE_FETCH_TIMEOUT_MS` is `15_000` milliseconds.
- `UTF8_FILE_NAME_FLAG` is `0x0800`.
- `STORE_COMPRESSION_METHOD` is `0`.
- `ZIP_ALLOWED_REMOTE_HOSTS` is `['mostaql.com', 'khamsat.com', 'nafezly.com']`.

| Function                                        | Summary                                                  | Inputs                                 | Outputs                   | Side effects, errors, and security                                                                                                                                                                      |
| ----------------------------------------------- | -------------------------------------------------------- | -------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createCrc32Table()`                            | Builds the 256-entry CRC32 lookup table.                 | None                                   | `Uint32Array`             | Pure initialization.                                                                                                                                                                                    |
| `calculateCrc32(data)`                          | Computes CRC32 for an entry byte array.                  | `Uint8Array`                           | Number                    | Pure calculation.                                                                                                                                                                                       |
| `toUint8Array(value)`                           | Converts a string or `ArrayBuffer` to bytes.             | String or `ArrayBuffer`                | `Uint8Array`              | UTF-8 encodes strings.                                                                                                                                                                                  |
| `normalizeZipEntryName(name, fallback)`         | Sanitizes an archive entry path.                         | Name and fallback                      | String                    | Converts backslashes, strips Windows drive roots, and removes `.` and `..` segments.                                                                                                                    |
| `createUniqueName(name, usedNames)`             | Appends `-2`, `-3`, or higher to avoid duplicate paths.  | Name and `Set<string>`                 | String                    | Mutates `usedNames`.                                                                                                                                                                                    |
| `sanitizeDownloadFilename(filename)`            | Sanitizes the output ZIP filename.                       | Filename string                        | String                    | Replaces invalid and control characters, blocks Windows reserved names, and ensures a `.zip` suffix. Falls back to `'rasid-export.zip'`.                                                                |
| `getDosDateTime(date)`                          | Encodes a `Date` as DOS time and date integers.          | `Date`                                 | Time and date object      | Clamps years between `1980` and `2107`.                                                                                                                                                                 |
| `writeUint16()` and `writeUint32()`             | Write little-endian integers to a `DataView`.            | `DataView`, offset, value              | Void                      | Binary serialization helpers.                                                                                                                                                                           |
| `createLocalFileHeader()`                       | Builds a ZIP local file header.                          | Entry, CRC32, name bytes               | `Uint8Array`              | Uses compression method `0` and UTF-8 filename flag `0x0800`.                                                                                                                                           |
| `createCentralDirectoryRecord()`                | Builds a ZIP central directory entry.                    | Entry, CRC32, name bytes, offset       | `CentralDirectoryRecord`  | Uses compression method `0` and UTF-8 filename flag `0x0800`.                                                                                                                                           |
| `createEndOfCentralDirectory()`                 | Builds the 22-byte end-of-central-directory record.      | Counts, size, offset                   | `Uint8Array`              | Pure binary serialization.                                                                                                                                                                              |
| `assertZip32Limit(label, value)`                | Rejects values above `0xffffffff`.                       | Label and number                       | Void or throws            | Throws an error naming the overflowing structure.                                                                                                                                                       |
| `isAllowedRemoteHost(hostname)`                 | Checks whether a hostname matches a supported platform.  | Hostname string                        | Boolean                   | Exact or subdomain match against `ZIP_ALLOWED_REMOTE_HOSTS`.                                                                                                                                            |
| `parseAllowedRemoteUrl(value)`                  | Validates a remote attachment URL.                       | URL string                             | `URL`                     | Requires `https:` and an allowed host. Strips username, password, and hash.                                                                                                                             |
| `parseContentLength(value)`                     | Parses a `Content-Length` header string.                 | Header string or `null`                | Number or `null`          | Rejects negative or non-finite values.                                                                                                                                                                  |
| `toBlobPart(bytes)`                             | Copies a `Uint8Array` into a fresh `ArrayBuffer`.        | `Uint8Array`                           | `ArrayBuffer`             | Avoids shared-buffer slicing issues.                                                                                                                                                                    |
| `createZipBlob(entries)`                        | Assembles the ZIP `Blob`.                                | `ResolvedZipEntry[]`                   | `Blob`                    | Enforces `MAX_ZIP32_ENTRIES` and ZIP32 size limits.                                                                                                                                                     |
| `readBoundedResponseBytes(response, remaining)` | Streams a response body under per-file and total limits. | `Response`, remaining byte budget      | `Promise<ArrayBuffer>`    | Cancels the reader immediately when received bytes exceed `10 MiB` or `remaining`.                                                                                                                      |
| `readFileEntry(file, remainingBytes)`           | Returns inline content or fetches a remote attachment.   | `ZipEntryInput`, remaining byte budget | String, buffer, or `null` | Fetches with `credentials: 'include'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, and timeout abort. Re-validates `response.url` to block redirects to disallowed hosts.                     |
| `createResolvedEntries(files)`                  | Resolves up to `80` entries and enforces byte budgets.   | `ZipEntryInput[]`                      | `ResolvedZipEntry[]`      | Writes `.error.txt` entries containing `Skipped attachment: <message>` for failed entries or files beyond `80`. `pushErrorEntry()` does not re-check the total byte budget before appending error text. |
| `createZipObjectUrl(filename, files)`           | Builds a ZIP archive and returns its Blob URL.           | Filename and input files               | `ZipObjectUrlResult`      | Calls `URL.createObjectURL(blob)` and catches errors into `{ success: false, error }`.                                                                                                                  |
| `revokeZipObjectUrl(objectUrl)`                 | Revokes a previously created Blob URL.                   | Object URL string                      | Void                      | Calls `URL.revokeObjectURL()`.                                                                                                                                                                          |

## Offscreen

### `src/features/offscreen/manager.ts`

This module defines the RPC protocol shared by the Chrome offscreen document and the Firefox local task path. It defines these constants:

- `OFFSCREEN_RPC_CHANNEL` is `'rasid:offscreen'`.
- `OFFSCREEN_TASKS` holds `'audio.play-notification'`, `'downloads.create-zip-url'`, `'downloads.revoke-object-url'`, `'monitoring.parse-listing-html'`, and `'monitoring.parse-project-html'`.
- `MAX_ZIP_TASK_FILES` is `80`.

| Function                                                                                     | Summary                                                          | Inputs                              | Outputs              | Side effects, errors, and security                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getChromeApi()`                                                                             | Reads `globalThis.chrome` for offscreen and context APIs.        | None                                | Chrome API or `null` | Feature detection helper.                                                                                                                                                                             |
| `getOffscreenDocumentUrl(documentPath)`                                                      | Removes a leading slash from an extension HTML path.             | Extension HTML path                 | String               | Normalizes paths for `chrome.offscreen.createDocument()`.                                                                                                                                             |
| `isOffscreenTask(value)`                                                                     | Type guard for task names.                                       | Unknown value                       | Boolean              | Checks membership in `OFFSCREEN_TASKS`.                                                                                                                                                               |
| `isRecord(value)` and `hasNoFields(value)`                                                   | Object shape guards.                                             | Unknown value                       | Boolean              | Rejects `null` and arrays.                                                                                                                                                                            |
| `isZipEntryInput()`, `isZipPayload()`, and `isRevokePayload()`                               | Type guards for download task payloads.                          | Unknown value                       | Boolean              | Enforces `MAX_ZIP_TASK_FILES`, non-empty filenames, and at least one of `content` or `url`.                                                                                                           |
| `isMonitoringHtmlPayload(value)`                                                             | Type guard for HTML parser payloads.                             | Unknown value                       | Boolean              | Requires a valid `PlatformId` and string `html`.                                                                                                                                                      |
| `isPayloadForTask(task, payload)`                                                            | Dispatches payload validation by task name.                      | Task and payload                    | Boolean              | Exhaustive switch over `OffscreenTask`.                                                                                                                                                               |
| `isSuccessResult()`, `isZipObjectUrlResult()`, `isJobRecord()`, and `isProjectParseResult()` | Type guards for task results.                                    | Unknown value                       | Boolean              | Validates response shapes returned from offscreen handlers.                                                                                                                                           |
| `isResultForTask(task, data)`                                                                | Dispatches result validation by task name.                       | Task and result                     | Boolean              | Exhaustive switch over `OffscreenTask`.                                                                                                                                                               |
| `isOffscreenProtocolMessage(value)`                                                          | Validates an incoming RPC request envelope.                      | Unknown value                       | Boolean              | Requires `channel`, `source: 'background'`, non-empty `requestId`, valid `task`, and valid `payload`.                                                                                                 |
| `isOffscreenTransportResponseForTask(value, task, requestId)`                                | Validates an RPC response envelope.                              | Value, task, request ID             | Boolean              | Verifies matching `task`, `requestId`, boolean `ok`, and matching `data` or string `error`.                                                                                                           |
| `createOffscreenTransportSuccess()` and `createOffscreenTransportFailure()`                  | Build typed RPC response envelopes.                              | Task, data or error, request ID     | Transport response   | Pure helpers.                                                                                                                                                                                         |
| `dispatchOffscreenTask(handlers, message)`                                                   | Calls the matching handler in `OffscreenTaskHandlerMap`.         | Handlers and envelope               | Task result          | Exhaustive switch over `message.task`.                                                                                                                                                                |
| `createOffscreenManager(options)`                                                            | Creates an `OffscreenManager` in `'document'` or `'local'` mode. | Mode, document path, local handlers | `OffscreenManager`   | In `'document'` mode, checks `chrome.runtime.getContexts()`, creates the document with reasons `AUDIO_PLAYBACK`, `BLOBS`, and `DOM_PARSER`, tolerates duplicate-create races, and sends RPC messages. |

### `src/features/offscreen/tasks.ts`

This module wraps audio and monitoring HTML parser offscreen tasks in typed helper functions.

| Function                                                         | Summary                                       | Inputs                       | Outputs                               | Side effects                                |
| ---------------------------------------------------------------- | --------------------------------------------- | ---------------------------- | ------------------------------------- | ------------------------------------------- |
| `registerNotificationAudioTask(offscreen, playNotification)`     | Registers the local audio handler.            | `OffscreenManager`, callback | Void                                  | Returns `{ success: true }` after playback. |
| `requestNotificationAudioTask(offscreen)`                        | Sends `audio.play-notification`.              | `OffscreenManager`           | `Promise<void>`                       | Calls `offscreen.request()`.                |
| `registerMonitoringHtmlParserTasks(offscreen, handlers)`         | Registers listing and project parse handlers. | `OffscreenManager`, handlers | Void                                  | Binds both monitoring parser task names.    |
| `requestMonitoringListingHtmlParse(offscreen, platformId, html)` | Sends `monitoring.parse-listing-html`.        | Manager, `PlatformId`, HTML  | `Promise<readonly JobRecord[]>`       | Calls `offscreen.request()`.                |
| `requestMonitoringProjectHtmlParse(offscreen, platformId, html)` | Sends `monitoring.parse-project-html`.        | Manager, `PlatformId`, HTML  | `Promise<Partial<JobRecord> \| null>` | Calls `offscreen.request()`.                |

### `src/app/offscreen/bootstrap-offscreen.ts`

This module initializes the `runtime.onMessage` listener inside the Chrome offscreen document.

| Function                           | Summary                                                     | Inputs                          | Outputs     | Side effects, errors, and security                                                                                            |
| ---------------------------------- | ----------------------------------------------------------- | ------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `handleTask(message)`              | Dispatches a validated envelope to `offscreenTaskHandlers`. | `OffscreenTaskEnvelope`         | Task result | Invokes audio, ZIP creation, Blob URL revocation, or platform HTML parsing handlers.                                          |
| `isTrustedOffscreenSender(sender)` | Checks that a message originates inside the extension.      | `Browser.runtime.MessageSender` | Boolean     | Rejects senders with a different `sender.id` or a defined `sender.tab`.                                                       |
| `initOffscreen()`                  | Registers the offscreen message listener once.              | None                            | Void        | Validates protocol and sender, sends typed success or failure responses asynchronously, and returns `true` for async replies. |

## Related documentation

- [Background runtime](../../08-background-runtime.md)
- [Runtime messaging](../../07-runtime-messaging.md)
- [Shared browser and storage source reference](shared-browser-storage.md)
