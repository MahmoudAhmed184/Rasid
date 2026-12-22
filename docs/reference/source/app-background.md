# Source reference: app background

This snapshot reflects commit `c6bc9ec` and package version `1.3.1` as of `2026-12-22`.

All modules in this document run in the extension background service worker or background script.

## `src/app/background/create-background-services.ts`

This module is the background composition root. It wires storage, offscreen or local task handling, notifications, audio, downloads, monitoring adapters, proposal generation, and the SignalR backend manager.

Direct AI provider code is imported lazily only in side builds where `WXT_ENABLE_UNSAFE_DIRECT_AI=true`. When `import.meta.env.CHROME` is false, the module registers local handlers for `downloads.create-zip-url` and `downloads.revoke-object-url` using dynamic imports of `src/features/downloads/zip-downloads.ts`.

### Exports

- `BackgroundApp` interface with `notifications`, `downloads`, `signalr`, `runtimeMessageHandlers`, and `ensureReady(reason)`.
- `createBackgroundApp()`.

### Functions and callbacks

| Function                                  | Purpose                                                          | Inputs        | Outputs                   | Side effects, errors, and security                                                                                                  |
| ----------------------------------------- | ---------------------------------------------------------------- | ------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `createBackgroundApp()`                   | Composes all background services and returns `BackgroundApp`.    | none          | `BackgroundApp`           | Uses `document` offscreen mode when `import.meta.env.CHROME` is true and `local` mode otherwise. Creates session secret storage.    |
| `enqueueIngestion(task)`                  | Serializes polling and SignalR ingestion tasks.                  | async task    | task result promise       | Chains promises so storage ingestion does not run concurrently.                                                                     |
| `isManualScanReason(reason)`              | Detects manual scan reasons.                                     | reason string | boolean                   | Matches `manual`, `checknow`, `check-now`, or `scan` case-insensitively.                                                            |
| `executePollingCycle(reason)`             | Calls `runPollingCycle()` with background dependencies.          | reason string | `Promise<JobBatchResult>` | Fetches feeds, filters and stores jobs, triggers notifications, and plays audio when enabled.                                       |
| `runPolling(reason)`                      | Dispatches manual or queued polling cycles.                      | reason string | `Promise<JobBatchResult>` | Manual scans bypass `ingestionQueue` and deduplicate concurrent calls via `inFlightManualScan`. Other scans use `enqueueIngestion`. |
| `signalr.onJobsReceived` callback         | Processes jobs pushed by the SignalR backend.                    | jobs array    | `Promise<void>`           | Runs `processRealtimeJobBatch()` inside `enqueueIngestion()`.                                                                       |
| `signalr.onPollingFallback` callback      | Runs fallback polling when the SignalR backend disconnects.      | reason string | `Promise<void>`           | Calls `runPolling(reason)`.                                                                                                         |
| `signalr.onAdminMessageReceived` callback | Stores unique backend admin broadcasts and notifies the user.    | admin payload | `Promise<void>`           | Skips duplicate `payload.id` values already in `storage.getAdminMessages()`. Logs notification failures with `console.warn`.        |
| `bootstrap(reason)`                       | Runs startup initialization once per worker start.               | reason string | `Promise<void>`           | Calls `storage.ensureDefaults()`, `offscreen.bootstrap()`, `downloads.reconcilePendingCleanups()`, and `signalr.bootstrap()`.       |
| `ensureReady(reason)`                     | Deduplicates concurrent bootstrap calls and skips repeated runs. | reason string | `Promise<void>`           | Shares `bootstrapPromise` while in flight and returns immediately once `isBootstrapped` is true.                                    |

## `src/app/background/background-messages.ts`

This module defines the typed runtime message contract, request and response validators, transport envelopes, dispatcher, and typed caller helpers. Automated coverage lives in `tests/src/app/background/background-messages.test.ts`.

This module exports these symbols.

- Types include `OpenChatBridgePromptFailureReason`, `OpenChatBridgePromptResponse`, `BackgroundMessageRequestMap`, `BackgroundMessageResponseMap`, `BackgroundMessageAction`, `BackgroundRuntimeMessage`, `BackgroundMessageHandlerMap`, and `BackgroundTransportResponse`.
- Helpers include `getBackgroundMessageAction`, `isBackgroundRuntimeMessage`, `isBackgroundTransportResponseForAction`, `createBackgroundTransportSuccess`, `createBackgroundTransportFailure`, `dispatchBackgroundMessage`, and `sendBackgroundMessage`.
- Request callers include `requestCheckNow`, `requestTestNotification`, `requestTestSound`, `requestUpdateAlarm`, `requestReconnectSignalR`, `requestDisconnectSignalR`, `requestDebugFetch`, `requestGenerateProposal`, `requestOpenChatBridgePrompt`, and `requestDownloadZip`.

### Constants

| Constant                            | Value                                        |
| ----------------------------------- | -------------------------------------------- |
| `BACKGROUND_ACTIONS`                | Set of the 10 allowed background action keys |
| `MAX_ZIP_MESSAGE_FILES`             | `80`                                         |
| `MAX_GENERATE_TEMPLATE_ID_LENGTH`   | `120`                                        |
| `MAX_BRIDGE_PROMPT_LENGTH`          | `20_000`                                     |
| `MAX_AI_CONTEXT_TITLE_LENGTH`       | `300`                                        |
| `MAX_AI_CONTEXT_DESCRIPTION_LENGTH` | `8_000`                                      |
| `MAX_AI_CONTEXT_FIELD_LENGTH`       | `1_000`                                      |
| `MAX_AI_CONTEXT_URL_LENGTH`         | `2_048`                                      |
| `MAX_AI_CONTEXT_TAGS`               | `30`                                         |
| `MAX_AI_CONTEXT_ATTACHMENTS`        | `10`                                         |
| `AI_CONTEXT_URL_HOSTS`              | `khamsat.com`, `mostaql.com`, `nafezly.com`  |

### Functions

| Function                                   | Purpose                                                        | Inputs            | Outputs                | Side effects, errors, and security                                 |
| ------------------------------------------ | -------------------------------------------------------------- | ----------------- | ---------------------- | ------------------------------------------------------------------ |
| `isRecord()`                               | Checks for a non-null, non-array object.                       | unknown           | type guard             | Internal validator helper.                                         |
| `hasOnlyAction()`                          | Checks `value.action === action`.                              | record, action    | boolean                | Prevents action mismatch inside request validators.                |
| `isFiniteNumber()`                         | Checks for a finite number.                                    | unknown           | type guard             | Used by interval, batch result, tab ID, and download validators.   |
| `isMonitoringErrors()`                     | Validates per-platform error map entries.                      | unknown           | type guard             | Requires string `message` and `failedAt` on each entry.            |
| `isBoundedString()`                        | Checks non-empty string within a character limit.              | value, maxLength  | type guard             | Validates prompt, title, description, and attachment names.        |
| `isOptionalBoundedString()`                | Checks absent or bounded string.                               | value, maxLength  | type guard             | Allows omitted or empty optional context fields.                   |
| `isAllowedAiContextUrl()`                  | Validates an `https:` marketplace URL within length limits.    | unknown           | type guard             | Uses `isAllowedPlatformHostname()` with `AI_CONTEXT_URL_HOSTS`.    |
| `isStringArray()`                          | Validates tag arrays.                                          | unknown           | type guard             | Caps array length at 30 and item length at 1,000.                  |
| `isProjectAttachment()`                    | Validates attachment objects.                                  | unknown           | boolean                | Requires bounded `name` up to 200 characters and allowed URL.      |
| `isAiRequestContext()`                     | Validates proposal generation context payloads.                | unknown           | type guard             | Checks title, description, 14 optional strings, tags, attachments. |
| `isZipEntryInput()`                        | Validates one ZIP file entry.                                  | unknown           | type guard             | Requires string `name` and at least one of `content` or `url`.     |
| `isJobBatchResult()`                       | Validates polling and SignalR batch outcomes.                  | unknown           | type guard             | Accepts `noop`, `failed`, `suppressed`, and `published` shapes.    |
| `isSuccessResult()`                        | Checks `{ success: true }`.                                    | unknown           | type guard             | Used by simple command responses.                                  |
| `isDebugFetchResult()`                     | Validates `debugFetch` response shape.                         | unknown           | type guard             | Requires boolean `success` and optional `length` or `error`.       |
| `isGenerateProposalResponse()`             | Validates `generateProposal` response shape.                   | unknown           | type guard             | Bridge `chatUrl` must already equal `normalizeAiChatUrl(chatUrl)`. |
| `isOpenChatBridgePromptResponse()`         | Validates `openChatBridgePrompt` response shape.               | unknown           | type guard             | Checks tab ID and status on success or known failure reason.       |
| `isZipDownloadResult()`                    | Validates `downloadZip` response shape.                        | unknown           | type guard             | Checks boolean `success` and optional `downloadId` or `error`.     |
| `isUpdateAlarmMessage()`                   | Validates `updateAlarm` request.                               | record            | type guard             | Optional `interval` must be finite.                                |
| `isGenerateProposalMessage()`              | Validates `generateProposal` request.                          | record            | type guard             | Checks bounded `templateId` and `isAiRequestContext()`.            |
| `isOpenChatBridgePromptMessage()`          | Validates `openChatBridgePrompt` request.                      | record            | type guard             | Checks bounded prompt and optional normalized ChatGPT URL.         |
| `isDownloadZipMessage()`                   | Validates `downloadZip` request.                               | record            | type guard             | Requires non-empty `filename` and up to 80 valid entries.          |
| `getBackgroundMessageAction()`             | Extracts a known action string from an unknown message.        | unknown           | action or `null`       | Unknown actions are ignored by the bus.                            |
| `isBackgroundRuntimeMessage()`             | Validates any request against `BACKGROUND_REQUEST_VALIDATORS`. | unknown           | type guard             | Gate before handler dispatch.                                      |
| `isBackgroundTransportResponseForAction()` | Validates response envelope for one action.                    | value, action     | type guard             | Verifies `ok`, matching `action`, and payload or error string.     |
| `createBackgroundTransportSuccess()`       | Creates `{ ok: true, action, data }`.                          | action, data      | transport response     | Pure helper.                                                       |
| `createBackgroundTransportFailure()`       | Creates `{ ok: false, action, error }`.                        | action, error     | transport response     | Pure helper.                                                       |
| `dispatchBackgroundMessage()`              | Routes a validated message to its handler.                     | handlers, message | handler return value   | Exhaustive switch over all 10 actions.                             |
| `sendBackgroundMessage()`                  | Sends a runtime message and validates the response.            | typed request     | typed response promise | Throws on invalid response envelope or when `ok` is false.         |
| `requestCheckNow()`                        | Sends `checkNow`.                                              | none              | `JobBatchResult`       | Runs a manual polling scan.                                        |
| `requestTestNotification()`                | Sends `testNotification`.                                      | none              | `{ success: true }`    | Triggers a test browser notification.                              |
| `requestTestSound()`                       | Sends `testSound`.                                             | none              | `{ success: true }`    | Starts notification audio playback without waiting for completion. |
| `requestUpdateAlarm()`                     | Sends `updateAlarm`.                                           | optional interval | `{ success: true }`    | Updates interval setting and re-bootstraps SignalR.                |
| `requestReconnectSignalR()`                | Sends `reconnectSignalR`.                                      | none              | `{ success: true }`    | Reconnects to the SignalR backend.                                 |
| `requestDisconnectSignalR()`               | Sends `disconnectSignalR`.                                     | none              | `{ success: true }`    | Disconnects into polling mode.                                     |
| `requestDebugFetch()`                      | Sends `debugFetch`.                                            | none              | diagnostics object     | Probes enabled platform monitoring sources.                        |
| `requestGenerateProposal()`                | Sends `generateProposal`.                                      | request           | proposal response      | Validates payload before rendering or calling a provider.          |
| `requestOpenChatBridgePrompt()`            | Sends `openChatBridgePrompt`.                                  | prompt, chatUrl   | bridge-open response   | Normalizes `chatUrl` when provided.                                |
| `requestDownloadZip()`                     | Sends `downloadZip`.                                           | filename, files   | download result        | Requests ZIP creation and browser download.                        |

## `src/app/background/background-message-bus.ts`

This module registers the `browser.runtime.onMessage` listener and enforces sender trust and payload validation.

### Constants

This module defines these constants.

- `TRUSTED_CONTENT_SCRIPT_HOSTS` contains `chat.openai.com`, `chatgpt.com`, `khamsat.com`, `mostaql.com`, and `nafezly.com`.
- `CONTENT_SCRIPT_ALLOWED_ACTIONS` contains `generateProposal`, `openChatBridgePrompt`, and `downloadZip`.

### Functions

| Function                                       | Purpose                                                        | Inputs                                     | Outputs                                      | Side effects, errors, and security                                                                              |
| ---------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `classifyRuntimeSender(sender)`                | Classifies a sender as `extension`, `content`, or `untrusted`. | runtime sender                             | `'extension'`, `'content'`, or `'untrusted'` | Rejects other extension IDs. Returns `untrusted` if `sender.url` is missing and `sender.tab` is present.        |
| `isAuthorizedRuntimeSender(sender, action)`    | Enforces per-action sender permissions.                        | runtime sender, action string              | boolean                                      | Extension pages may send all actions. Content scripts may send only the 3 actions in the allowlist.             |
| `registerBackgroundRuntimeMessageBus(options)` | Attaches the `browser.runtime.onMessage` listener.             | `ensureReady`, `handlers`, optional logger | `void`                                       | Ignores offscreen RPC synchronously, rejects untrusted senders and invalid payloads, and calls `ensureReady()`. |

This module uses `browser.runtime.onMessage`, `browser.runtime.id`, and `browser.runtime.getURL`.

## `src/app/background/background-runtime-handlers.ts`

This module implements every background action handler.

### Exports

- `createBackgroundRuntimeHandlers(deps)`.

### Constants

- `CHATGPT_BRIDGE_SCRIPT_FILE = '/chatgpt-bridge.js'`.
- `TAB_COMPLETE_WAIT_TIMEOUT_MS = 10_000`.
- `TAB_NAVIGATION_MONITOR_TIMEOUT_MS = 30_000`.

### Dependencies

`BackgroundRuntimeHandlerDependencies` accepts `storage`, `notifications`, `downloads`, `audio`, `offscreen`, `signalr`, `monitoring`, `proposals`, `proposalRepository`, and `runPolling`.

### Functions

| Function                                                  | Purpose                                                                          | Inputs                                      | Outputs                        | Side effects, errors, and security                                                                                                      |
| --------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `getErrorMessage(error)`                                  | Converts an unknown error to a string.                                           | unknown                                     | string                         | Uses `error.message` for `Error` instances.                                                                                             |
| `ensureChatBridgePermission(chatUrl)`                     | Checks or requests optional ChatGPT host permission.                             | normalized ChatGPT URL                      | boolean or `'unsupported'`     | Calls `hasChatBridgePermission()` and `requestChatBridgePermission()`.                                                                  |
| `isTabReady(tab)`                                         | Checks whether a tab finished loading on an allowed ChatGPT host.                | optional tab object                         | boolean                        | Rejects `about:blank`, `chrome://`, `edge://`, and non-ChatGPT URLs.                                                                    |
| `waitForTabComplete(tabId, timeoutMs)`                    | Waits for a ChatGPT tab to finish loading or close.                              | tab ID, optional timeout default 10,000 ms  | `{ closed, url? }`             | Listens to `tabs.onUpdated` and `tabs.onRemoved` and polls `tabs.get` every 100 ms until ready, closed, or timed out.                   |
| `monitorBridgeTabNavigation(deps, activeMonitors, tabId)` | Re-injects the bridge script if a tab navigates while a prompt is still pending. | deps, monitor map, tab ID, optional timeout | cleanup function               | Stores active monitor per tab in `activeBridgeTabMonitors`. Stops after 30,000 ms, tab close, or empty pending prompt.                  |
| `resolveCurrentTabUrl(tabId, fallbackUrl)`                | Refreshes a tab URL if it is ready on an allowed host.                           | tab ID, optional fallback URL               | `Promise<string                | undefined>`                                                                                                                             | Ignores `tabs.get` failures and returns `fallbackUrl`. |
| `resolveChatBridgeTab(chatUrl)`                           | Reuses an existing ChatGPT tab or opens a new one.                               | normalized ChatGPT URL                      | tab ID, status, and URL        | Queries the target host and the alternate allowed host when permitted. Focuses window via `windows.update`. Throws if tab closes.       |
| `injectChatBridge(tabId)`                                 | Injects `/chatgpt-bridge.js` into the target tab.                                | tab ID                                      | `Promise<void>`                | Uses `browser.scripting.executeScript`.                                                                                                 |
| `openChatBridgePrompt(deps, activeMonitors, message)`     | Stores pending prompt, monitors navigation, and injects the bridge script.       | deps, monitor map, request message          | `OpenChatBridgePromptResponse` | Uses `tab.chatUrl                                                                                                                       |                                                        | chatUrl` as the target URL. On failure, stops monitoring and clears the pending prompt. |
| `downloadZip(deps, message)`                              | Creates a ZIP object URL, starts a download, and tracks cleanup.                 | deps, download message                      | `ZipDownloadResult`            | Uses `saveAs: true`. Revokes object URL on immediate failure or tracking failure. Calls `downloads.search` to reconcile fast downloads. |
| `createBackgroundRuntimeHandlers(deps)`                   | Returns the `BackgroundMessageHandlerMap` for all 10 actions.                    | `BackgroundRuntimeHandlerDependencies`      | `BackgroundMessageHandlerMap`  | Keeps `activeBridgeTabMonitors` in closure state.                                                                                       |

The handler map implements these actions.

- `checkNow` calls `deps.runPolling('manual-check')`.
- `testNotification` calls `deps.notifications.showTestNotification()` and returns `{ success: true }`.
- `testSound` starts `deps.audio.playNotification()` without awaiting completion, logs warnings on error, and returns `{ success: true }`.
- `updateAlarm` persists `message.interval` when provided and calls `deps.signalr.bootstrap('settings-updated')`.
- `reconnectSignalR` calls `deps.signalr.reconnect()`.
- `disconnectSignalR` calls `deps.signalr.disconnect()`.
- `debugFetch` probes only monitoring adapters whose `resolveFeeds(settings)` result is non-empty.
- `generateProposal` delegates to `deps.proposals.generate(message.templateId, message.context)`.
- `openChatBridgePrompt` delegates to `openChatBridgePrompt()`.
- `downloadZip` delegates to `downloadZip()`.

These documents cover related runtime details.

- [Runtime messaging](../../07-runtime-messaging.md)
- [Realtime, notifications, and downloads](features-realtime-notifications-downloads.md)
