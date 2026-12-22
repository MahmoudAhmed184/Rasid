# Rasid | راصد

Rasid is a cross-browser Manifest V3 WebExtension for Arabic freelancing platforms. It monitors Mostaql, Khamsat, and Nafezly, filters listings, sends desktop notifications, tracks projects, and drafts proposals in English and Arabic. Standard builds use a user-mediated ChatGPT bridge. Direct AI provider requests exist only in builds compiled with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.

ملخص بالعربية: راصد إضافة متصفح تتابع فرص العمل الحر على مستقل وخمسات ونفذلي، ترسل تنبيهات فردية للمشاريع، تحفظ المشاريع المتابعة، وتساعد في تجهيز العروض باللغتين العربية والإنجليزية عبر ChatGPT للمراجعة اليدوية. الاتصال المباشر بمزودي الذكاء الاصطناعي متاح فقط في بناء جانبي غير آمن.

## Contents

- [Project status](#project-status)
- [Supported platforms](#supported-platforms)
- [Browser support](#browser-support)
- [Main capabilities](#main-capabilities)
- [What ships in this repository](#what-ships-in-this-repository)
- [How the extension works](#how-the-extension-works)
- [Architecture overview](#architecture-overview)
- [Repository layout](#repository-layout)
- [Key files](#key-files)
- [Getting started](#getting-started)
- [Development commands](#development-commands)
- [Build commands](#build-commands)
- [GitHub release flow](#github-release-flow)
- [Loading in Chrome](#loading-in-chrome)
- [Loading in Firefox](#loading-in-firefox)
- [Configuration overview](#configuration-overview)
- [AI proposal modes](#ai-proposal-modes)
- [ChatGPT bridge behavior](#chatgpt-bridge-behavior)
- [SignalR and polling](#signalr-and-polling)
- [Content scripts](#content-scripts)
- [Offscreen and local tasks](#offscreen-and-local-tasks)
- [Storage and privacy](#storage-and-privacy)
- [Permissions](#permissions)
- [Security notes](#security-notes)
- [Backup import and export](#backup-import-and-export)
- [Testing and validation](#testing-and-validation)
- [Release checklist](#release-checklist)
- [Troubleshooting](#troubleshooting)
- [Documentation index](#documentation-index)
- [Known limitations](#known-limitations)
- [Contributing and maintenance](#contributing-and-maintenance)

## Project status

These values match the repository as of 2026-12-22 (`c6bc9ec`):

| Field               | Current value                                                                         |
| ------------------- | ------------------------------------------------------------------------------------- |
| Package name        | `rasid`                                                                               |
| Extension name      | `Rasid \| راصد`                                                                       |
| Version             | `1.3.1`                                                                               |
| Manifest version    | MV3                                                                                   |
| Build system        | WXT `^0.21.5`                                                                         |
| Language            | TypeScript `^6.0.3` and .NET `10.0` (backend)                                         |
| Node.js requirement | `>=20.19.0`                                                                           |
| .NET SDK pin        | `10.0.404` (`global.json`, `latestFeature` roll-forward)                              |
| Browser targets     | Chrome MV3 and Firefox MV3                                                            |
| UI languages        | Arabic (`ar`, right to left) and English (`en`, left to right)                        |
| Standard build      | Mostaql, Khamsat, Nafezly, injected ChatGPT bridge, and default SignalR backend       |
| Direct AI build     | Optional OpenAI, Gemini, and Claude calls gated by `WXT_ENABLE_UNSAFE_DIRECT_AI=true` |

## Supported platforms

`src/platforms/registry.ts` registers three platforms: `mostaql`, `khamsat`, and `nafezly`.

| Platform | Background monitoring | SignalR payloads | Content script               | Proposal drafting | Autofill | Export                        |
| -------- | --------------------- | ---------------- | ---------------------------- | ----------------- | -------- | ----------------------------- |
| Mostaql  | Yes                   | Yes              | Yes, `https://mostaql.com/*` | Yes               | Yes      | Yes, project and message ZIPs |
| Khamsat  | Yes                   | Yes              | Yes, `https://khamsat.com/*` | Yes               | Yes      | No                            |
| Nafezly  | Yes                   | Yes              | Yes, `https://nafezly.com/*` | Yes               | Yes      | No                            |

## Browser support

This table compares the generated browser builds:

| Browser target      | Build command           | Output directory   | Manifest details                                                                                                                               |
| ------------------- | ----------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome MV3          | `npm run build:chrome`  | `dist/chrome-mv3`  | Background service worker, `offscreen` permission, `minimum_chrome_version: "120"`, `optional_host_permissions`                                |
| Firefox MV3         | `npm run build:firefox` | `dist/firefox-mv3` | WXT background script, no `offscreen` permission, Gecko ID `rasid@mostaql-notifier`, `strict_min_version: "140.0"`, `optional_permissions` too |
| Firefox for Android | `npm run build:firefox` | `dist/firefox-mv3` | Gecko Android `strict_min_version: "142.0"`                                                                                                    |

WXT outputs generated pages such as `popup.html` and `dashboard.html` in the build directory. Firefox builds also declare `data_collection_permissions.required: ["websiteContent"]` in `browser_specific_settings.gecko`.

## Main capabilities

Rasid provides these features:

- Background feed monitoring for Mostaql, Khamsat, and Nafezly with a 1-minute default and minimum check interval.
- SignalR realtime job delivery with automatic polling fallback and a polling-only option.
- Manual scanning and source diagnostics from the popup.
- Individual desktop notifications per job with a 300 ms stagger and optional chime audio played once per batch.
- Bilingual Arabic and English UI in the popup, dashboard, notifications, and injected platform panels with live direction switching.
- Dashboard tabs for overview, filters, prompt templates, quick proposal template, tracked projects, Mostaql bid tracker, settings, and backup import and export.
- Light and dark theme adaptation using CSS variables on Mostaql injected widgets and modals.
- User-mediated ChatGPT bridge prompt injection for `chatgpt.com` and `chat.openai.com` after optional host permission approval.
- Direct OpenAI, Gemini, and Claude requests only when built with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.
- Backend admin broadcast reception displayed in the popup banner and desktop notifications.
- Mostaql project and message export into ZIP archives with bounded remote attachment downloads.

## What ships in this repository

The repository contains these parts:

- WebExtension source under `entrypoints/` and `src/`.
- Static icons under `public/icons/` and platform logos under `public/platforms/`.
- Build, lint, format, Vitest, Playwright, and `web-ext` configuration at the root.
- Optional ASP.NET Core SignalR backend under `server/`. It is excluded from WebExtension release ZIPs.

The extension runs only bundled code and does not execute remote scripts.

## How the extension works

The extension runs through this sequence:

1. `entrypoints/background.ts` creates the background app and attaches lifecycle, alarm, download, notification, and runtime message handlers.
2. `src/app/background/create-background-services.ts` wires storage, platform monitoring adapters, notifications, audio, downloads, SignalR, offscreen or local tasks, prompt templates, and proposal generation.
3. Polling fetches marketplace HTML, checks for anti-bot challenges, parses listings, filters jobs before ingestion, hydrates new items, saves state, and sends notifications.
4. SignalR listens for `NewJobsDetected` on the default backend and routes normalized jobs through the same batch publisher as polling.
5. Content scripts mount platform UI only on matching domains and receive narrowed repositories for prompts, proposals, and project tracking.
6. Standard proposal generation renders a prompt, saves it in `pendingChatGptPrompt`, opens or focuses the ChatGPT tab, and injects `/chatgpt-bridge.js` after permission approval. Direct AI builds may instead call the selected provider API.

## Architecture overview

This diagram shows how the extension layers depend on each other:

```text
WXT entrypoints
  background, popup, dashboard, content scripts, offscreen, chatgpt-bridge
        |
src/app
  composition roots, IPC message bus, runtime handlers, UI controllers
        |
src/features
  monitoring, realtime, notifications, offscreen, downloads, proposals, backup, settings
        |
src/entities
  domain models, defaults, URL validators, SignalR defaults, AI provider adapters
        |
src/platforms
  Mostaql, Khamsat, and Nafezly adapters, parsers, selectors, bid tracker, content UI
        |
src/shared
  browser helpers, storage modules, DOM sanitization, i18n, challenge detection, Arabic parsers
```

Chrome uses an offscreen document for audio synthesis, `DOMParser` HTML parsing, and ZIP Blob URL creation. Firefox omits the `offscreen` entrypoint and runs the same task contract in the background script.

## Repository layout

These top-level folders hold the project files:

```text
entrypoints/    WXT entrypoints (background, chatgpt-bridge, dashboard, popup, offscreen, content scripts)
src/
  app/          Composition roots, IPC message bus, and UI controllers
  entities/     Domain models, defaults, validators, and AI provider adapters
  features/     Monitoring, SignalR, notifications, offscreen, downloads, proposals, backup, settings
  platforms/    Mostaql, Khamsat, and Nafezly adapters, parsers, and content UI
  shared/       Browser permissions, storage modules, safe HTML, i18n, network, and Arabic parsing
public/
  icons/        16 px, 48 px, and 128 px extension icons
  platforms/    Platform logos used in notifications and UI
design/         Icon source assets
scripts/        Release ZIP, checksum, evidence, and changelog note scripts
docs/           Architecture docs, guides, store-review notes, and source reference docs
tests/          Unit, integration, fixture, and E2E tests
server/         Optional ASP.NET Core SignalR backend and xUnit v3 tests
.github/        Community files, issue forms, PR template, security policy, and CI workflows
```

Generated or local folders are `.wxt/`, `dist/`, `.output/`, `.test-dist/`, `coverage/`, `test-results/`, `playwright-report/`, and `node_modules/`.

## Key files

This table lists the main configuration and runtime files:

| File                                                                                                 | Purpose                                                                                            |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [package.json](package.json)                                                                         | Scripts, dependencies, Node.js engine constraint, and version `1.3.1`.                             |
| [global.json](global.json)                                                                           | .NET SDK pin (`10.0.404` with `latestFeature` roll-forward) and Microsoft Testing Platform config. |
| [wxt.config.ts](wxt.config.ts)                                                                       | Manifest generation, browser permissions, host permissions, ZIP naming, and SignalR Vite plugin.   |
| [eslint.config.mjs](eslint.config.mjs)                                                               | Type-aware ESLint rules, unsafe DOM syntax bans, and `src/entities/` import boundary checks.       |
| [entrypoints/background.ts](entrypoints/background.ts)                                               | MV3 background entrypoint and listener registration.                                               |
| [src/app/background/create-background-services.ts](src/app/background/create-background-services.ts) | Background service composition root.                                                               |
| [src/app/background/background-message-bus.ts](src/app/background/background-message-bus.ts)         | Sender authorization, payload validation, and message dispatch.                                    |
| [src/app/background/background-messages.ts](src/app/background/background-messages.ts)               | Runtime message contracts and validators.                                                          |
| [entrypoints/chatgpt-bridge.ts](entrypoints/chatgpt-bridge.ts)                                       | Unlisted ChatGPT bridge script injected on demand after permission approval.                       |
| [src/features/offscreen/manager.ts](src/features/offscreen/manager.ts)                               | Shared contract for Chrome offscreen tasks and Firefox local background tasks.                     |
| [src/platforms/registry.ts](src/platforms/registry.ts)                                               | Registered platform modules and SignalR support flags.                                             |
| [src/shared/i18n/index.ts](src/shared/i18n/index.ts)                                                 | Language state, `t()` lookup with prototype guards, date formatting, and storage sync.             |
| [src/shared/dom/safe-html.ts](src/shared/dom/safe-html.ts)                                           | HTML sanitization helpers used by platform parsers and DOM builders.                               |
| [src/shared/storage/extension-storage.ts](src/shared/storage/extension-storage.ts)                   | Storage facade over settings, jobs, prompts, tracking, runtime, language, notifications, and more. |
| [server/Directory.Build.props](server/Directory.Build.props)                                         | Backend analyzers, warnings as errors, deterministic builds, and CI locked restore.                |
| [server/Directory.Packages.props](server/Directory.Packages.props)                                   | Central NuGet package versions for the backend and its tests.                                      |
| [.github/workflows/extension-release.yml](.github/workflows/extension-release.yml)                   | Manual release workflow for checks, ZIP packaging, evidence, draft release, and attestations.      |
| [.github/workflows/server-dotnet.yml](.github/workflows/server-dotnet.yml)                           | Manual backend restore, build, test, and publish smoke workflow.                                   |
| [PRIVACY.md](PRIVACY.md)                                                                             | Local storage and network disclosure based on the current codebase.                                |

## Getting started

Install these tools first:

- Node.js `20.19.0` or newer
- npm
- .NET SDK `10.0.404` if you work on `server/`

Install dependencies from the committed lockfile:

```bash
npm ci
```

`npm ci` triggers `wxt prepare` through `postinstall`. Use `npm install` only when adding or updating packages.

## Development commands

Run these scripts from the repository root:

| Command                    | Purpose                                                                          |
| -------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev:chrome`       | Start WXT development mode for Chrome MV3.                                       |
| `npm run dev:firefox`      | Start WXT development mode for Firefox MV3.                                      |
| `npm run typecheck`        | Run TypeScript with `--noEmit`.                                                  |
| `npm run lint`             | Run `lint:ts` unused checks and type-aware ESLint.                               |
| `npm run lint:fix`         | Run ESLint with auto-fixes.                                                      |
| `npm test`                 | Run test typecheck, Vitest unit tests, and Vitest integration tests.             |
| `npm run test:unit`        | Run Vitest tests under `tests/src/entities`, `shared`, and `platforms`.          |
| `npm run test:integration` | Run Vitest tests under `tests/src/app`, `tests/src/features`, and `entrypoints`. |
| `npm run test:e2e:chrome`  | Run Playwright Chromium extension smoke, workflow, and screenshot tests.         |
| `npm run test:e2e:firefox` | Build Firefox, lint with `web-ext`, run Firefox Vitest and Playwright tests.     |
| `npm run test:coverage`    | Run Vitest with V8 coverage output under `coverage/vitest/`.                     |
| `npm run format`           | Format the repository with Prettier.                                             |
| `npm run format:check`     | Check repository formatting with Prettier.                                       |

## Build commands

Run these scripts to build and package the extension:

| Command                 | Purpose                                           |
| ----------------------- | ------------------------------------------------- |
| `npm run build`         | Build Chrome MV3 and Firefox MV3 outputs.         |
| `npm run build:chrome`  | Build `dist/chrome-mv3`.                          |
| `npm run build:firefox` | Build `dist/firefox-mv3`.                         |
| `npm run zip:chrome`    | Package the Chrome MV3 build with WXT.            |
| `npm run zip:firefox`   | Package the Firefox MV3 build and source archive. |
| `npm run lint:firefox`  | Run `web-ext lint --source-dir dist/firefox-mv3`. |

Run `npm run build:firefox` before `npm run lint:firefox` because `web-ext lint` reads `dist/firefox-mv3`.

## GitHub release flow

Releases are manual GitHub draft releases. Chrome Web Store upload, Firefox AMO signing, and automated store publishing are out of scope.

`package.json` holds the canonical version. Update it in a regular pull request before dispatching the release workflow.

These scripts support local release preparation:

| Command                                                   | Purpose                                                                          |
| --------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run release:check`                                   | Run format check, lint, tests, build, Firefox lint, Chrome E2E, and Firefox E2E. |
| `npm run release:zip`                                     | Build and move Chrome MV3, Firefox MV3, and Firefox source ZIPs into `.output/`. |
| `npm run release:evidence`                                | Write `.output/SHA256SUMS.txt` and `.output/release-evidence.json`.              |
| `npm run release:notes -- 1.3.1 .output/release-notes.md` | Extract the matching `CHANGELOG.md` section into `.output/release-notes.md`.     |

The manual workflow [.github/workflows/extension-release.yml](.github/workflows/extension-release.yml) runs on Node.js `24`. Dispatch it with `create_release=false` to verify packaging, then with `create_release=true` to create a draft release. Set `generate_attestations=true` to attach artifact attestations.

A `v1.3.1` release produces these files in `.output/`:

- `rasid-v1.3.1-chrome-mv3.zip`
- `rasid-v1.3.1-firefox-mv3.zip`
- `rasid-v1.3.1-firefox-sources.zip`
- `SHA256SUMS.txt`
- `release-evidence.json`

## Loading in Chrome

Follow these steps to load the unpacked Chrome build:

1. Build the Chrome package:

    ```bash
    npm run build:chrome
    ```

2. Open `chrome://extensions/`.
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Choose `dist/chrome-mv3`.

## Loading in Firefox

Follow these steps to load the temporary Firefox add-on:

1. Build the Firefox package:

    ```bash
    npm run build:firefox
    ```

2. Open `about:debugging#/runtime/this-firefox`.
3. Select **Load Temporary Add-on**.
4. Choose `dist/firefox-mv3/manifest.json`.

## Configuration overview

Rasid stores settings in `browser.storage.local` and exposes them in the dashboard:

| Setting area      | Current behavior                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Global monitoring | `systemEnabled` turns monitoring on or off.                                                                                          |
| Platforms         | `monitoredPlatforms` toggles `mostaql`, `khamsat`, and `nafezly`.                                                                    |
| Language          | `language` switches the extension between Arabic (`ar`) and English (`en`), with live RTL and LTR updates.                           |
| Notification mode | `auto`, `signalr`, or `polling`. Enabled SignalR platforms use SignalR unless you pick `polling`.                                    |
| Polling interval  | Clamped between 1 and 30 minutes. Default is 1 minute.                                                                               |
| SignalR backend   | Fixed to `https://rasid.runasp.net/jobNotificationHub`. Settings do not persist custom SignalR URLs.                                 |
| Filters           | Minimum budget, minimum hiring rate, include and exclude keywords, maximum duration, minimum client age, and quiet hours.            |
| AI                | Standard builds use `bridge` mode and a ChatGPT URL. Direct provider controls appear only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.   |
| Prompts           | Reusable prompt templates and one quick proposal template.                                                                           |
| Backup            | Dashboard export and import for settings, language, monitoring data, tracked projects, prompts, and autofill drafts without secrets. |

## AI proposal modes

This table compares the two proposal generation modes:

| Mode     | Network behavior                                                                                                                       | Storage behavior                                                                    | User action                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------- |
| `bridge` | Requests optional ChatGPT host permission if needed, opens or focuses the ChatGPT URL, and injects `/chatgpt-bridge.js`.               | Saves a short-lived `pendingChatGptPrompt` record in `browser.storage.local`.       | Review and submit the prompt manually in ChatGPT. |
| `direct` | Available only when built with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`. Calls OpenAI, Gemini, or Claude after provider permission approval. | Stores `aiApiKeySecret` in `browser.storage.session` and clears it from `settings`. | Review the generated text before using autofill.  |

Direct provider calls use `maxOutputTokens: 900`, `temperature: 0.4`, and a 45-second timeout that stays active while reading the response body. Standard builds force `aiExecutionMode` to `'bridge'`.

## ChatGPT bridge behavior

`entrypoints/chatgpt-bridge.ts` is an unlisted WXT script packaged as `/chatgpt-bridge.js`. It is not listed as a static manifest content script.

The bridge allows two hosts:

- `https://chatgpt.com/*`
- `https://chat.openai.com/*`

The bridge runs through these steps:

1. Renders prompt variables locally with untrusted platform fields wrapped in delimiters.
2. Stores a `pendingChatGptPrompt` record with ID, target host, creation time, 5-minute expiry, and a 20,000-character limit.
3. Sends `openChatBridgePrompt` to the background worker.
4. Requests optional host permission for the ChatGPT host if it is not yet granted.
5. Focuses an existing ChatGPT tab or opens a new one and tracks tab navigation up to 30 seconds.
6. Injects `/chatgpt-bridge.js` using `browser.scripting.executeScript`.
7. Finds the ChatGPT input element, writes the prompt, dispatches input events, and clears the matching prompt record.

The bridge never clicks the ChatGPT send button. Opening the bridge can fail with `permission-denied`, `unsupported`, `tab-open-failed`, or `injection-failed`.

## SignalR and polling

The default backend URL is `https://rasid.runasp.net/jobNotificationHub`.

`src/features/realtime/signalr-manager.ts` configures `@microsoft/signalr` with WebSockets, Server-Sent Events, and Long Polling. It handles two hub events:

- `NewJobsDetected` sends normalized job batches through the same publisher as polling.
- `AdminMessageReceived` saves valid messages in `adminMessages`, shows a desktop notification, and updates the popup banner.

Alarms drive health checks (every 1 minute), 4.5-minute lease rotation, reconnects with backoff capped at 15 minutes, and polling fallback.

`src/features/monitoring/run-polling-cycle.ts` runs polling fallback:

- Fetches feed HTML with `GET`, `credentials: 'omit'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, and a 15-second timeout.
- Detects anti-bot challenge pages (including HTTP 202 responses and body markers) before parsing.
- Filters candidate jobs before ingestion and limits synchronous manual-scan hydration to 4 jobs per platform.
- Enforces per-platform hydration delays: 3,000 ms for Mostaql, 2,000 ms for Khamsat, and 1,000 ms for Nafezly.
- Marks unseen Khamsat requests older than 48 hours as seen without sending notifications.
- Updates runtime monitoring timestamps and per-platform error summaries.

## Content scripts

This table lists the static content scripts registered by WXT:

| Entrypoint                                                                   | Match pattern           | Role                                                                                                           |
| ---------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| [entrypoints/mostaql.content/index.ts](entrypoints/mostaql.content/index.ts) | `https://mostaql.com/*` | Project tracking, proposal drafting, autofill, theme-aware widgets, homepage stats, profile tools, ZIP export. |
| [entrypoints/khamsat.content/index.ts](entrypoints/khamsat.content/index.ts) | `https://khamsat.com/*` | Request panel, proposal drafting, project tracking, and autofill.                                              |
| [entrypoints/nafezly.content/index.ts](entrypoints/nafezly.content/index.ts) | `https://nafezly.com/*` | Project panel, proposal drafting, project tracking, and autofill.                                              |

Content scripts receive narrowed repositories from `src/app/repositories/browser-repositories.ts` instead of full settings or backup access.

## Offscreen and local tasks

Chrome MV3 uses `entrypoints/offscreen/index.html` and `src/app/offscreen/bootstrap-offscreen.ts` for three tasks:

- generating notification chime audio
- parsing marketplace HTML with `DOMParser`
- creating and revoking ZIP Blob URLs

Firefox MV3 omits the `offscreen` entrypoint and runs `createOffscreenManager({ mode: 'local' })` inside the background script. Both browsers share the task contract in `src/features/offscreen/manager.ts` and `src/features/offscreen/tasks.ts`.

## Storage and privacy

Persistent state lives in `browser.storage.local`. Direct AI API keys live in `browser.storage.session` under `aiApiKeySecret`.

Persistent snapshot keys in `SNAPSHOT_KEYS` are `settings`, `seenJobs`, `recentJobs`, `stats`, `trackedProjects`, `prompts`, `proposalTemplate`, `notificationsEnabled`, and `runtime`.

Auxiliary keys in `browser.storage.local` are `language`, `pendingChatGptPrompt`, `mostaql_pending_autofill`, `khamsat_pending_autofill`, `nafezly_pending_autofill`, `notification:<notificationId>`, `download-cleanup:<downloadId>`, and `adminMessages`.

`adminMessages` keeps up to 20 deduplicated messages with the newest message first. Dismissing messages in the popup marks them read.

Read [PRIVACY.md](PRIVACY.md) and [docs/17-privacy-and-security-model.md](docs/17-privacy-and-security-model.md) for full details.

## Permissions

`wxt.config.ts` generates all manifest permissions.

| Permission      | Chrome | Firefox | Reason                                                                            |
| --------------- | ------ | ------- | --------------------------------------------------------------------------------- |
| `alarms`        | Yes    | Yes     | Polling, SignalR health checks, lease rotation, and reconnect scheduling.         |
| `downloads`     | Yes    | Yes     | Saving generated ZIP archives.                                                    |
| `notifications` | Yes    | Yes     | Desktop job, admin, and test notifications.                                       |
| `scripting`     | Yes    | Yes     | On-demand `/chatgpt-bridge.js` injection after optional host permission approval. |
| `storage`       | Yes    | Yes     | Settings, jobs, language, prompts, tracking, runtime, and temporary state.        |
| `offscreen`     | Yes    | No      | Chrome audio synthesis, `DOMParser` parsing, and ZIP Blob URL creation.           |

Required host permissions:

| Host                         | Reason                                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| `https://mostaql.com/*`      | Mostaql monitoring, content panels, project extraction, autofill, and ZIP exports. |
| `https://khamsat.com/*`      | Khamsat monitoring, content panel, and autofill.                                   |
| `https://nafezly.com/*`      | Nafezly monitoring, content panel, and autofill.                                   |
| `https://rasid.runasp.net/*` | Default SignalR backend.                                                           |
| `http://localhost/*`         | Local extension and backend development.                                           |

Optional host permissions (also emitted in `optional_permissions` on Firefox MV3):

| Host                                          | Reason                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| `https://chatgpt.com/*`                       | On-demand ChatGPT bridge injection after user approval.                     |
| `https://chat.openai.com/*`                   | On-demand bridge injection for the legacy ChatGPT host after user approval. |
| `https://api.openai.com/*`                    | Direct AI builds only: OpenAI proposal generation.                          |
| `https://generativelanguage.googleapis.com/*` | Direct AI builds only: Gemini proposal generation.                          |
| `https://api.anthropic.com/*`                 | Direct AI builds only: Claude proposal generation.                          |

## Security notes

These controls protect runtime boundaries:

- `src/app/background/background-message-bus.ts` checks sender identity and restricts content script senders to `generateProposal`, `openChatBridgePrompt`, and `downloadZip`.
- Offscreen RPC uses a dedicated channel, request IDs, payload guards, response guards, and same-extension sender checks.
- `src/shared/storage/extension-storage.ts` serializes monitoring writes through `ingestQueue`, and `src/shared/storage/modules/runtime-storage.ts` serializes runtime updates through `writeQueue`.
- `src/shared/dom/safe-html.ts` sanitizes HTML parsing, and ESLint blocks `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, and `Function`.
- `src/shared/i18n/index.ts` guards dictionary and interpolation lookups with `Object.hasOwn`.
- Prompt rendering wraps untrusted marketplace fields in delimiters before sending text to ChatGPT or an AI provider.
- Gemini sends its API key in the `x-goog-api-key` header instead of the URL query string.
- Notification click URLs and remote ZIP attachment URLs accept only HTTPS URLs on `mostaql.com`, `khamsat.com`, `nafezly.com`, and their subdomains.
- ZIP exports cap entry count at 80, per-file size at 10 MiB, total entry bytes at 50 MiB, and remote fetch timeout at 15 seconds. Redirects to disallowed hosts fail.
- Filename sanitization strips leading and trailing dots and replaces Windows reserved names with `rasid-export.zip`.
- Direct-mode API keys live in `browser.storage.session` without extra encryption.

## Backup import and export

Dashboard backup export produces `rasid_backup_<YYYY-MM-DD>.json`:

- Includes `schemaVersion: 1` and `exportedAt`.
- Exports normalized `SNAPSHOT_KEYS`, `language`, and valid platform autofill drafts.
- Omits `settings.aiApiKey`, `aiApiKeySecret`, `pendingChatGptPrompt`, and `adminMessages`.

Dashboard backup import performs these steps:

- Rejects non-object payloads, unsupported `schemaVersion` values, and payloads with no recognized backup keys.
- Normalizes imported values and ignores `runtime` from the backup file.
- Preserves `language` and valid platform autofill drafts.
- Removes `pendingChatGptPrompt` and clears `aiApiKeySecret` from session storage.
- Requires confirmation in the dashboard before writing changes.

## Testing and validation

Run the full extension and backend checks:

```bash
npm run release:check
dotnet restore server/src/Rasid.Server.sln --locked-mode
dotnet build server/src/Rasid.Server.sln -c Release --no-restore
dotnet test server/src/Rasid.Server.sln -c Release --no-build
```

For backend release changes, also run the publish smoke check:

```bash
dotnet publish server/src/Rasid.Server.csproj -c Release --no-restore -o /tmp/rasid-server-publish
```

Automated coverage includes Vitest unit and integration tests for entities, storage, parsing, i18n, AI providers, platform adapters, messaging, monitoring, SignalR, notifications, downloads, popup, and dashboard. Playwright covers Chrome MV3 extension workflows, multilingual dashboard screenshots, and Firefox generated pages. Firefox checks also run `web-ext lint` and a `web-ext run` smoke test. Backend tests use xUnit v3 on Microsoft Testing Platform. Read [tests/README.md](tests/README.md) and [docs/20-testing-strategy.md](docs/20-testing-strategy.md) for details.

## Release checklist

Complete these steps for a release:

1. Update the version in `package.json` and add a matching `## vX.Y.Z - YYYY-MM-DD` section to `CHANGELOG.md`.
2. Run `npm ci`.
3. Run `npm run release:check`.
4. Run `npm run release:zip`.
5. Run `npm run release:evidence`.
6. Run `npm run release:notes -- <version> .output/release-notes.md`.
7. Confirm `.output/` contains the three ZIPs, `SHA256SUMS.txt`, `release-evidence.json`, and `release-notes.md`.
8. Run the backend restore, build, test, and publish smoke commands if `server/` changed.
9. Inspect `dist/chrome-mv3/manifest.json` and `dist/firefox-mv3/manifest.json` for permissions, hosts, and content scripts.
10. Load `dist/chrome-mv3` in Chrome and test popup, dashboard, language switching, notifications, monitoring, content scripts, and ChatGPT bridge injection.
11. Load `dist/firefox-mv3/manifest.json` in Firefox and repeat those checks.
12. Dispatch `Extension Release` with `create_release=false` to verify CI packaging.
13. Dispatch `Extension Release` again with `create_release=true` to create the draft GitHub release.
14. Confirm [PRIVACY.md](PRIVACY.md) and [docs/16-store-review-notes.md](docs/16-store-review-notes.md) match the generated manifests.

## Troubleshooting

Use this table to diagnose common problems:

| Symptom                                     | Check                                                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| WXT types are missing                       | Run `npm ci` or `npm run postinstall` to regenerate `.wxt/`.                                                       |
| Firefox lint cannot find `dist/firefox-mv3` | Run `npm run build:firefox` first.                                                                                 |
| No notifications appear                     | Check browser notification permission, `notificationsEnabled`, quiet hours, and enabled platform filters.          |
| SignalR does not connect                    | Check dashboard connection status. Packaged builds connect only to `https://rasid.runasp.net/jobNotificationHub`.  |
| Polling finds no jobs                       | Run popup diagnostics and inspect runtime monitoring errors in the dashboard.                                      |
| Direct AI mode is missing                   | Rebuild with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`. Standard builds force `bridge` mode.                              |
| Direct AI mode fails                        | Check provider, model, session API key, and optional provider host permission. Error text is redacted.             |
| ChatGPT bridge prompt does not appear       | Check ChatGPT host permission, target URL allowlist, injection result, and the 5-minute prompt expiry.             |
| Autofill does not fill the form             | Check that the queued draft platform and project ID match the open page and that the form fields finished loading. |

Read [docs/14-troubleshooting.md](docs/14-troubleshooting.md) for more checks.

## Documentation index

Start at [docs/README.md](docs/README.md). These docs cover the core areas:

- [docs/01-overview.md](docs/01-overview.md)
- [docs/02-high-level-architecture.md](docs/02-high-level-architecture.md)
- [docs/03-runtime-data-flow.md](docs/03-runtime-data-flow.md)
- [docs/06-storage-and-state.md](docs/06-storage-and-state.md)
- [docs/10-ai-proposals-and-chatgpt-bridge.md](docs/10-ai-proposals-and-chatgpt-bridge.md)
- [docs/12-browser-permissions-and-privacy.md](docs/12-browser-permissions-and-privacy.md)
- [docs/13-build-test-release.md](docs/13-build-test-release.md)
- [docs/reference/folder-structure.md](docs/reference/folder-structure.md)
- [docs/reference/source/entrypoints.md](docs/reference/source/entrypoints.md)
- [server/README.md](server/README.md)
- [tests/README.md](tests/README.md)

## Known limitations

These limits apply as of 2026-12-22:

- Standard builds omit direct AI provider mode. Direct AI builds send prompt content and your API key from the browser to the selected provider.
- ChatGPT bridge mode writes the prompt into the page but does not submit it.
- Browser-store submission is outside the release workflow. Releases produce GitHub draft release assets only.
- Firefox E2E automation tests generated manifests, `web-ext run` loading, and Playwright rendering of popup and dashboard pages. It does not match Chrome extension-context E2E coverage.
- `server/` is excluded from WebExtension release ZIPs.

## Contributing and maintenance

Follow the existing module boundaries. Keep WXT entrypoints thin, put platform code in `src/platforms/<platform>/`, put reusable workflows in `src/features/`, put domain contracts in `src/entities/`, and put helpers in `src/shared/`.

When you change behavior, permissions, platforms, AI handling, storage, or release output, update `README.md`, [PRIVACY.md](PRIVACY.md), [docs/16-store-review-notes.md](docs/16-store-review-notes.md), and the affected files under `docs/`.
