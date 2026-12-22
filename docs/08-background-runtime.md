# Background runtime

This reference documents background worker bootstrap, alarms, SignalR lifecycle, polling execution, notifications, audio, and ZIP downloads as of 2026-12-22 at commit `c6bc9ec`.

## Entrypoint

`entrypoints/background.ts` calls `defineBackground({ type: "module" })` and runs these steps on worker startup.

1. Calls `restrictBrowserSessionStorageToTrustedContexts()`.
2. Creates the background app with `createBackgroundApp()`.
3. Registers notification listeners and prunes expired notification payloads.
4. Registers download `onChanged` cleanup listeners.
5. Attaches `runtime.onInstalled`, `runtime.onStartup`, and `alarms.onAlarm` listeners.
6. Calls `registerBackgroundRuntimeMessageBus()`.
7. Starts `backgroundApp.ensureReady("worker-start")`.

## Bootstrap

`createBackgroundApp().ensureReady(reason)` shares a single in-flight promise and skips re-running once bootstrapped.

1. Calls `storage.ensureDefaults()`.
2. Calls `offscreen.bootstrap()`.
3. Calls `downloads.reconcilePendingCleanups()`.
4. Calls `signalr.bootstrap(reason)`.

## Alarms

`ALARM_NAMES` in `src/features/realtime/constants.ts` defines four alarms.

| Alarm name          | Cadence or delay                           | Role                                                                                                             |
| ------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `jobs:poll`         | `settings.interval` (1 to 30 minutes)      | Runs polling when in polling or fallback mode, or when no live SignalR socket exists.                            |
| `signalr:health`    | `1` minute                                 | Detects expired leases or missing connections without interrupting manual disconnects or active backoff windows. |
| `signalr:lease`     | `4.5` minutes after connect or event       | Rotates out of the live SignalR socket before worker suspension and shifts briefly to polling.                   |
| `signalr:reconnect` | Exponential delay from `1` to `15` minutes | Retries SignalR connection after failure, close, or lease rotation.                                              |

`executeSignalREffects()` in `src/features/realtime/signalr-effects.ts` checks `browser.alarms.get()` before scheduling a periodic alarm. If an existing alarm already has the matching `periodInMinutes`, it skips `browser.alarms.create()` so repeated bootstraps do not starve the timer.

## SignalR lifecycle

`resolveDesiredTransport()` selects one of three transports.

- `disabled` when `settings.systemEnabled === false`.
- `polling` when no enabled platform supports SignalR or when `settings.notificationMode === "polling"`.
- `signalr` otherwise.

`SignalRStatus` values are `idle`, `connecting`, `connected`, `polling`, `backoff`, and `suspended`. The client uses `DEFAULT_SIGNALR_URL` (`https://rasid.runasp.net/jobNotificationHub`), negotiates WebSockets, Server-Sent Events, or Long Polling, sets `serverTimeoutInMilliseconds` to `120000`, and sets `keepAliveIntervalInMilliseconds` to `15000`.

When `handleAlarm()` handles `signalr:lease`, it passes `skipConnect: true` to `bootstrapInternal()` so the worker does not immediately open a replacement socket during rotation. When `handleHealthAlarm()` runs, it returns early if the connection was manually disconnected or if a `backoff` or `polling` retry time has not passed.

## Polling runtime

`runPollingCycle()` runs inside `ingestionQueue` for scheduled polls and bypasses the queue through `inFlightManualScan` for manual checks.

- Returns `noop` with `system-disabled` when monitoring is disabled.
- Returns `noop` with `no-platforms` when no platform feeds are enabled.
- Fetches feeds with a 15-second timeout (`2000` ms on manual scans), `GET`, `credentials: "omit"`, `cache: "no-store"`, and `referrerPolicy: "no-referrer"`.
- Treats HTTP `202`, empty HTML, and `detectChallengePage()` hits as fetch errors, recording them in `lastMonitoringErrors`.
- Hydrates unseen Khamsat candidates to confirm a publish date within 48 hours (`KHAMSAT_PUBLISH_FRESHNESS_HOURS`).
- Hydrates unseen non-Khamsat candidates with per-platform delays (Mostaql `3000` ms, Khamsat `2000` ms, Nafezly `1000` ms) on scheduled polls.
- Uses a `3800` ms total budget, `1500` ms hydration budget, concurrency of `4`, and at most `4` synchronous non-Khamsat hydrations per platform on manual scans.
- Applies `applyJobFilters()` before ingestion. Stale Khamsat items and filtered-out items are passed to `rememberJobsWithoutStats()`.
- Calls `storage.ingestJobs()` for matching jobs, updates runtime timestamps and errors, calls `storage.mergeRecentJobs()`, and calls `publishJobBatch()`.

## Notifications and audio

`createNotificationService()` creates one notification per job rather than grouping jobs into a summary alert.

- Syncs active language from extension storage via `syncLanguage()` before formatting text with `t()`.
- Staggers multiple job notifications by `index * 300` ms (`NOTIFICATION_STAGGER_MS`) to prevent notification coalescing.
- Uses `/platforms/Mostql.png`, `/platforms/Khamsat.png`, or `/platforms/Nafezly.png`, falling back to `/icons/icon128.png`.
- Stores `notification:<id>` before calling `browser.notifications.create()` and deletes it if creation throws or the notification closes.
- Re-validates the stored URL against HTTPS `mostaql.com`, `khamsat.com`, and `nafezly.com` on click before opening a new tab.
- Includes `buttons`, `priority: 2`, `requireInteraction: true`, and `onButtonClicked` on Chrome and non-Firefox builds. Omits those fields and listener on Firefox.

`onAdminMessageReceived` checks existing `adminMessages` for duplicate IDs before storing and calling `showAdminMessageNotification()`.

`createAudioService()` plays a two-tone sine sequence (`800` Hz for `0.15` s, then `1000` Hz at `0.2` s for `0.15` s). It deduplicates concurrent calls in both the background wrapper and direct playback helper, and closes the `AudioContext` in `finally`. A fallback timer (`maxDurationMs + 100`) resolves playback if audio hardware is suspended. The `testSound` message handler fires playback without awaiting completion.

## Downloads

`downloadZip` in `src/app/background/background-runtime-handlers.ts` coordinates archive exports.

1. Sends `downloads.create-zip-url` to the offscreen or local task manager.
2. Starts the save dialog with `browser.downloads.download({ url, filename, saveAs: true })`.
3. Revokes the object URL immediately if `browser.downloads.download()` throws.
4. Persists a `download-cleanup:<downloadId>` record through `downloads.trackObjectUrlDownload()`.
5. Calls `browser.downloads.search({ id: downloadId })` to reconcile immediately if the fast Blob download already reached `complete` or `interrupted`.

`zip-downloads.ts` limits archives to `80` entries, `10` MiB per remote file, `50` MiB total entry bytes, and a `15`-second remote fetch timeout. It checks `response.url` after fetch to block redirects off `mostaql.com`, `khamsat.com`, and `nafezly.com`, and streams bodies to enforce byte limits. Dot-only or Windows reserved archive names (`CON`, `PRN`, `AUX`, `NUL`, `COM1` through `COM9`, `LPT1` through `LPT9`) sanitize to `rasid-export.zip`.

## Validation commands

Run these commands to verify background changes.

```bash
npm run typecheck
npm run lint
npm run build
npm run lint:firefox
```

## Related documents

- [Runtime data flow](03-runtime-data-flow.md)
- [Runtime messaging](07-runtime-messaging.md)
