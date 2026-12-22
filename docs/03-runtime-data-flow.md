# Runtime data flow

This document traces the main runtime flows through the current source modules as of 2026-12-22.

## Polling flow

Scheduled polling runs inside `ingestionQueue`. Manual checks bypass `ingestionQueue` and deduplicate concurrent calls through `inFlightManualScan`.

```mermaid
flowchart TD
    A["Alarm or manual check"] --> B["runPollingCycle()"]
    B --> C["adapter.resolveFeeds(settings)"]
    C --> D["fetchPlatformFeedJobsResult()"]
    D --> E["Offscreen or local parseListingHtml()"]
    E --> F["Split unseen jobs into Khamsat and other platforms"]
    F --> G["Hydrate detail HTML and check Khamsat 48h freshness"]
    G --> H["applyJobFilters(job, settings)"]
    H --> I["rememberJobsWithoutStats() for stale or filtered jobs"]
    H --> J["storage.ingestJobs(matchingJobs)"]
    J --> K["storage.patchRuntimeState() and mergeRecentJobs()"]
    K --> L["publishJobBatch()"]
    L --> M["Individual notifications and optional audio"]
```

Key source files implement each step of the polling cycle.

- `src/features/monitoring/run-polling-cycle.ts` orchestrates feed fetching, hydration, pre-ingestion filtering, and batch publishing.
- `src/features/monitoring/fetch-platform-html.ts` fetches HTML with `GET`, `credentials: "omit"`, `cache: "no-store"`, `referrerPolicy: "no-referrer"`, and a 15-second timeout that stays active through `response.text()`. It treats HTTP `202` and `detectChallengePage()` matches as upstream challenge errors.
- `src/platforms/registry.ts`, `src/platforms/*/monitoring.ts`, and `src/platforms/*/html-parser.ts` resolve feed URLs and parse stripped HTML documents.
- `src/features/monitoring/job-filters.ts` applies budget, hiring rate, include and exclude keyword, duration, client age, and quiet hours rules.

If every enabled platform fails to fetch, `runPollingCycle()` returns `kind: "failed"` with per-platform entries in `monitoringErrors`. Unseen Khamsat requests must have a publish date within 48 hours. Stale Khamsat requests and filtered-out jobs go to `rememberJobsWithoutStats()`, so they do not raise `todayCount` or appear in `recentJobs`.

Manual scans enforce a 3800 ms total budget, a 2000 ms per-fetch timeout, and a 1500 ms hydration budget. They run with concurrency of 4 and cap synchronous detail hydrations at 4 per non-Khamsat platform. When detail-dependent filters are active, budget-skipped non-Khamsat candidates stay unseen for the next scheduled poll.

## SignalR flow

The SignalR manager receives pushed jobs and developer broadcasts over a single hub connection to `https://rasid.runasp.net/jobNotificationHub`.

```mermaid
flowchart TD
    A["Background bootstrap"] --> B["createSignalRManager()"]
    B --> C["HubConnectionBuilder.withUrl(DEFAULT_SIGNALR_URL)"]
    C --> D["NewJobsDetected event"]
    D --> E["normalizeJobRecord() and lease refresh"]
    E --> F["enqueueIngestion() to processRealtimeJobBatch()"]
    F --> G["Filter by enabled platform and applyJobFilters()"]
    G --> H["storage.ingestJobs(candidates)"]
    H --> I["publishJobBatch()"]
    I --> J["Individual notifications and optional audio"]
```

Developer broadcasts travel on the same connection.

1. The SignalR hub emits `AdminMessageReceived`.
2. `createSignalRManager()` validates `id`, non-empty `message`, `createdAt`, and optional `url`.
3. `createBackgroundApp()` checks `storage.getAdminMessages()` and drops duplicate IDs.
4. `storage.storeAdminMessage()` prepends the record and caps the list at 20 items.
5. `notifications.showAdminMessageNotification()` creates a browser notification with a validated HTTPS URL if present.
6. The popup reads `adminMessages`, displays unread broadcasts, and marks them read on dismissal.

The manager coordinates worker suspension through four alarm names.

- `jobs:poll`
- `signalr:health`
- `signalr:lease`
- `signalr:reconnect`

## Polling fallback flow

Fallback always invokes `runPollingCycle()` through `onPollingFallback`. These conditions trigger fallback polling.

- `settings.notificationMode` is set to `polling`, or no SignalR-capable platform is enabled.
- A `jobs:poll` alarm fires while no live SignalR connection exists or SignalR is in a fallback state.
- A SignalR connection attempt fails or closes unexpectedly.
- A live SignalR lease expires after 4.5 minutes or a previous worker instance held the live session.
- The `signalr:lease` alarm rotates out of the active socket before browser worker suspension.

`handleHealthAlarm()` skips manual disconnects and active `backoff` or `polling` retry windows before `nextReconnectAt`, so it preserves scheduled reconnect delays.

## Notification flow

`publishJobBatch()` evaluates quiet hours, then runs notification creation and optional audio playback in parallel via `Promise.all()`. Audio errors are logged and do not block notification delivery.

```mermaid
flowchart TD
    A["publishJobBatch()"] --> B["createNotificationService().showJobsNotification()"]
    B --> C["syncLanguage() from extension storage"]
    C --> D["Wait index * 300 ms stagger"]
    D --> E["normalizeNotificationUrl() HTTPS platform allowlist"]
    E --> F["storage.storeNotificationPayload()"]
    F --> G["browser.notifications.create()"]
    G --> H["onClicked or onButtonClicked"]
    H --> I["consumeNotificationPayload() and normalize URL again"]
    I --> J["browser.tabs.create()"]
```

Closed notifications delete their stored payload. Registering notification handlers prunes expired payloads older than 24 hours.

## Direct AI provider mode flow

Direct AI provider mode runs only in builds where `WXT_ENABLE_UNSAFE_DIRECT_AI=true` and `settings.aiExecutionMode` is `"direct"`.

1. A content script or dashboard calls `requestGenerateProposal()`.
2. `createPlatformContentServices()` clamps `AiRequestContext` field lengths, tags, and attachments before sending the message.
3. The background handler resolves the prompt template from `ProposalTemplateCatalog`, falling back to `default_proposal` and `DEFAULT_PROMPTS` if needed.
4. `renderPromptTemplate()` wraps every untrusted variable value and keeps `system` instructions separate.
5. `generateProposal()` verifies the optional host permission for the selected provider.
6. The provider adapter posts to the provider HTTPS endpoint with a 45-second timeout that stays active through reading the response body.
7. The background handler returns the normalized direct proposal result or a categorized `AiProviderError`.

## ChatGPT bridge flow

Standard builds always use the ChatGPT bridge.

1. `generateProposal()` calls `generateBridgeProposal()`, which combines trusted instructions, the system prompt, and rendered user text up to 20,000 characters.
2. The caller invokes `requestOpenChatBridgePrompt(prompt, chatUrl)`.
3. The background handler checks or requests optional host permission for `https://chatgpt.com/*` or `https://chat.openai.com/*`.
4. `resolveChatBridgeTab()` focuses an existing tab on the target host or a permitted alternate ChatGPT host. If none exists, it creates a tab and waits up to 10 seconds.
5. `proposalRepository.setPendingBridgePrompt()` saves the prompt under `pendingChatGptPrompt` in `browser.storage.local` with a 5-minute expiry and the resolved target host.
6. `monitorBridgeTabNavigation()` watches tab updates for up to 30 seconds in case redirects or reloads require reinjection.
7. `browser.scripting.executeScript()` injects `/chatgpt-bridge.js`.
8. The ChatGPT bridge waits up to 25 seconds for a visible editable input, writes the prompt, and clears the matching record. It then runs a 2.5-second hydration watcher that restores wiped text unless the user edits or submits.

## Platform content and autofill flow

Each platform content script starts two independent loops.

```mermaid
flowchart TD
    A["Content script entrypoint"] --> B["bootstrapPlatformContent()"]
    B --> C["adapter.matchPage()"]
    C --> D["Mount matching adapter.ui contributions"]
    D --> E["Use prompts, tracking, proposals, and downloads services"]
    A --> F["bootstrapPlatformAutofill()"]
    F --> G["Check project page and read queued autofill draft"]
    G --> H["adapter.applyProposalAutofill()"]
    H --> I["Clear draft, disconnect observer, and stop polling"]
    G --> J["onQueuedAutofillChanged re-arms polling for new drafts"]
```

Autofill drafts older than 5 minutes are cleared without filling form fields.

## Backup flow

The dashboard exports and imports extension state through `createBackupRepository()`.

For export, these steps run.

1. `backupRepository.exportAll()` reads `SNAPSHOT_KEYS`, `language`, and `PROPOSAL_STATE_KEYS`.
2. It normalizes the snapshot through `normalizeStoredStateSnapshot()` and valid autofill drafts through `normalizeProposalStateBackupPatch()`.
3. It sets `schemaVersion: 1` and `exportedAt`, omits `pendingChatGptPrompt`, `adminMessages`, and session AI keys, and writes `rasid_backup_<YYYY-MM-DD>.json`.

For import, these steps run.

1. The dashboard validates and previews the JSON object and asks for user confirmation.
2. `backupRepository.importAll()` rejects non-objects, unsupported `schemaVersion` values, and objects without recognized backup keys.
3. It normalizes the imported state, drops `runtime` from the write patch, and removes `pendingChatGptPrompt` and invalid autofill keys. It preserves `language` in top-level storage and `settings`.
4. It clears `aiApiKeySecret` from `browser.storage.session` when `aiSecrets` is supplied.

## Related documents

- [Storage and state](06-storage-and-state.md)
- [Runtime messaging](07-runtime-messaging.md)
- [Background runtime](08-background-runtime.md)
