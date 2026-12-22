# Privacy disclosure

Last updated: 2026-12-22 (`v1.3.1`, commit `c6bc9ec`).

This document describes what Rasid stores locally and what it sends over the network. Every statement reflects the code in this repository.

## Local storage

Rasid stores operational state in `browser.storage.local`. Direct AI provider API keys live separately in `browser.storage.session` and are restricted to trusted extension contexts where the browser supports `storage.session.setAccessLevel`.

### Persistent snapshot keys

These keys are part of the core stored state snapshot in `src/shared/storage/storage-keys.ts`:

- `settings`
- `seenJobs`
- `recentJobs`
- `stats`
- `trackedProjects`
- `prompts`
- `proposalTemplate`
- `notificationsEnabled`
- `runtime`

### Auxiliary keys

Rasid also stores these keys in `browser.storage.local`:

- `language` stores the selected interface language (`ar` or `en`).
- `pendingChatGptPrompt` stores a short-lived one-shot prompt for the ChatGPT bridge. It expires after 5 minutes and caps text at 20,000 characters.
- `mostaql_pending_autofill` stores a queued proposal draft for Mostaql.
- `khamsat_pending_autofill` stores a queued proposal draft for Khamsat.
- `nafezly_pending_autofill` stores a queued proposal draft for Nafezly.
- `notification:<notificationId>` stores the click URL, optional job ID, and timestamp for an active desktop notification.
- `download-cleanup:<downloadId>` tracks generated Blob URLs awaiting cleanup after a download finishes.
- `adminMessages` stores up to 20 backend broadcast messages, newest first, deduplicated by message ID.

### AI API keys

In unsafe direct AI provider builds, Rasid stores the API key in `browser.storage.session` under `aiApiKeySecret`.

The persistent `settings` object always stores `settings.aiApiKey` as an empty string. When Rasid finds a legacy key in persistent `settings`, it moves the key to session storage and removes it from `settings`. Rasid does not encrypt the key before writing it to `browser.storage.session`. After a browser session restart, you must enter the key again.

### Backup exports and imports

A backup export reads `SNAPSHOT_KEYS`, `language`, and the three platform autofill keys (`mostaql_pending_autofill`, `khamsat_pending_autofill`, and `nafezly_pending_autofill`). The exported file includes `schemaVersion: 1`, `exportedAt`, and normalized copies of those keys.

Backup exports omit `settings.aiApiKey`, `aiApiKeySecret`, `pendingChatGptPrompt`, `adminMessages`, notification payloads, and download-cleanup records.

Backup imports normalize incoming values, preserve `language` and valid autofill drafts, and ignore `runtime` from the file. An import removes any stale `pendingChatGptPrompt` and clears `aiApiKeySecret` from session storage so you must re-enter any direct AI provider key.

## Requests to Mostaql

Rasid sends HTTP `GET` requests to `https://mostaql.com/*` in these cases.

### Background polling requests

`src/features/monitoring/run-polling-cycle.ts`, `src/features/monitoring/fetch-platform-html.ts`, and `src/platforms/mostaql/monitoring.ts` poll these feeds:

- `https://mostaql.com/projects?sort=latest`
- `https://mostaql.com/projects?category=development&sort=latest`
- `https://mostaql.com/projects?category=ai-machine-learning&sort=latest`

Each request appends a `_cb=<timestamp>` query parameter to bypass caches.

Polling requests use these properties:

- Method is `GET` with no body.
- `credentials` is `'omit'`.
- `cache` is `'no-store'`.
- `referrerPolicy` is `'no-referrer'`.
- Timeout is 15 seconds.
- Headers are `Accept`, `Accept-Language`, `Cache-Control`, and `Pragma`.

### Background project hydration requests

When polling finds a new job, Rasid fetches the project detail page URL and parses it locally. Hydration requests use `GET`, `credentials: 'omit'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, and a 15-second timeout. Rasid waits at least 3,000 ms between Mostaql hydration requests.

### Popup diagnostics request

The popup diagnostics action calls the same HTML fetch path for each enabled platform, including Mostaql.

### Bid tracker and homepage requests

The dashboard bid tracker and Mostaql homepage analytics code in `src/platforms/mostaql/bid-tracker.ts` fetch these URLs:

- `https://mostaql.com/dashboard/bids?page=<n>&sort=latest` (up to 20 pages, with `Accept: application/json` and `X-Requested-With: XMLHttpRequest`)
- `https://mostaql.com/` (with `Accept: text/html`)

Both requests use `GET`, `credentials: 'include'`, and a 10-second timeout. Because `credentials` is `'include'`, the browser may send your Mostaql session cookies.

### Deep project scraping from the content script

`src/platforms/mostaql/content/data.ts` may fetch a validated Mostaql project page URL with `fetch(projectUrl)` to gather tags and metadata for export and proposal context. This same-origin `GET` request uses default browser credentials.

### Attachment and media export downloads

When you export a project or conversation, `src/features/downloads/zip-downloads.ts` may fetch HTTPS attachment URLs to include them in a ZIP archive.

Remote ZIP attachment fetches enforce these limits:

- Method is `GET` with `credentials: 'include'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, and a 15-second timeout.
- Only HTTPS URLs on `mostaql.com`, `khamsat.com`, `nafezly.com`, and their subdomains are allowed. Redirects to any other host fail.
- Each archive holds at most 80 entries.
- Each remote file is capped at 10 MiB (`10 * 1024 * 1024` bytes).
- Combined archive entry data is capped at 50 MiB (`50 * 1024 * 1024` bytes).

### Mostaql payload summary

Rasid sends no custom `POST` or `PUT` application payloads to Mostaql. It sends only `GET` requests, standard headers, and cookies on paths that use `credentials: 'include'` or same-origin defaults.

## Requests to Khamsat

Rasid sends HTTP `GET` requests to `https://khamsat.com/*` in these cases.

### Background polling requests

`src/platforms/khamsat/monitoring.ts` polls `https://khamsat.com/community/requests` with a `_cb=<timestamp>` query parameter. It uses `GET`, `credentials: 'omit'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, and a 15-second timeout.

### Request hydration requests

When polling finds a new Khamsat request, Rasid fetches the request URL with `GET`, `credentials: 'omit'`, and a 15-second timeout. Rasid waits at least 2,000 ms between Khamsat hydration requests. Unseen Khamsat requests older than 48 hours are marked seen and do not trigger notifications.

### Page content script behavior

The Khamsat content script reads the currently open request page DOM for tracking, proposal drafting, and autofill. It makes no extra requests to Khamsat during normal panel use.

## Requests to Nafezly

Rasid sends HTTP `GET` requests to `https://nafezly.com/*` in these cases.

### Background polling requests

`src/platforms/nafezly/monitoring.ts` polls `https://nafezly.com/projects` with a `_cb=<timestamp>` query parameter. It uses `GET`, `credentials: 'omit'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, and a 15-second timeout.

### Project hydration requests

When polling finds a new Nafezly project, Rasid fetches the project URL with `GET`, `credentials: 'omit'`, and a 15-second timeout. Rasid waits at least 1,000 ms between Nafezly hydration requests.

### Page content script behavior

The Nafezly content script reads the currently open project page DOM for tracking, proposal drafting, and autofill. It makes no extra requests to Nafezly during normal panel use.

## Requests to the SignalR backend

Rasid connects to `https://rasid.runasp.net/jobNotificationHub`. The packaged extension accepts only this backend URL and does not persist custom SignalR URLs in `settings`.

`src/features/realtime/signalr-manager.ts`, `src/features/realtime/signalr-reducer.ts`, and `src/features/realtime/signalr-effects.ts` manage this connection. SignalR uses WebSockets, Server-Sent Events, and Long Polling transports.

The extension receives two hub events:

- `NewJobsDetected` delivers normalized job listing batches from the backend.
- `AdminMessageReceived` delivers broadcast messages with `id`, `message`, `createdAt`, and an optional `url`.

Rasid does not send prompts, proposals, or project contents back to the SignalR backend.

Received admin messages are saved under `adminMessages`, shown in the popup until marked read, and may trigger a desktop notification. Clicking an admin message notification opens its URL only when the URL uses HTTPS on `mostaql.com`, `khamsat.com`, `nafezly.com`, or one of their subdomains.

## Requests to AI providers

Rasid sends requests to an AI provider API only when all four conditions hold:

- The extension was built with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.
- `settings.aiExecutionMode` is `'direct'`.
- You granted optional host permission for the selected provider.
- A model name and session API key are set.

Each provider request uses a 45-second timeout that stays active while reading the response body. The rendered prompt comes from the supported platform page and may include these fields:

- title, description, and URL
- tags and category
- budget, duration, publish date, project ID, and project status
- client name, client type, hiring rate, and client joined date
- open projects count, underway projects count, communications count, and attachment metadata

### OpenAI

- Endpoint: `POST https://api.openai.com/v1/responses`
- Headers: `authorization: Bearer <apiKey>` and `content-type: application/json`
- Body fields: `model`, optional `instructions`, `input`, `temperature`, `max_output_tokens`, and optional `metadata`

### Gemini

- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
- Headers: `content-type: application/json` and `x-goog-api-key: <apiKey>`
- Body fields: optional `systemInstruction`, `contents`, and optional `generationConfig`

### Claude

- Endpoint: `POST https://api.anthropic.com/v1/messages`
- Headers: `content-type: application/json`, `x-api-key: <apiKey>`, `anthropic-version: 2023-06-01`, and `anthropic-dangerous-direct-browser-access: true`
- Body fields: `model`, optional `system`, `messages`, `temperature`, and `max_tokens`

## ChatGPT bridge mode

When `settings.aiExecutionMode` is not `'direct'`, Rasid makes no direct AI provider API request. Standard builds always use `bridge` mode.

In `bridge` mode, Rasid completes these steps:

1. Renders the proposal prompt locally.
2. Stores the prompt in `browser.storage.local` under `pendingChatGptPrompt` with an expiry timestamp and target host.
3. Requests optional host permission for `https://chatgpt.com/*` or `https://chat.openai.com/*` if it is not yet granted.
4. Opens or focuses the normalized ChatGPT URL on `https://chatgpt.com/` or `https://chat.openai.com/`.
5. Injects `/chatgpt-bridge.js` using `browser.scripting.executeScript`.
6. Writes the prompt into the page input field and clears the matching `pendingChatGptPrompt` record.

Rasid does not click the send button on ChatGPT. You review and submit the prompt yourself.

## Other network requests

`src/app/popup/popup.css` and `src/app/dashboard/dashboard.css` load the Cairo font stylesheet from `https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600&display=swap` when you open the popup or dashboard. That request uses standard browser CSS loading and sends no extension storage data.

Rasid makes no external analytics, telemetry, or contributor lookup requests.

## Summary of what Rasid does not send

Based on the repository code as of 2026-12-22:

- Rasid sends no custom `POST` or `PUT` payloads to Mostaql, Khamsat, or Nafezly.
- Rasid sends no user prompts, proposals, or scraped project payloads to the SignalR backend.
- Rasid does not auto-submit prompts in ChatGPT bridge mode or proposals on marketplaces.
- Rasid omits AI API keys, `pendingChatGptPrompt`, and `adminMessages` from backup exports.
- Rasid does not encrypt AI API keys before storing them in `browser.storage.session`.
