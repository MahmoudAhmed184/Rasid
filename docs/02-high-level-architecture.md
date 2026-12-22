# High-level architecture

Rasid uses a feature-first WebExtension architecture. WXT discovers browser entrypoints and generates Manifest V3 output, while reusable TypeScript modules live under `src/`.

## Layer layout

The source tree separates WXT entrypoints from domain and platform logic.

```text
entrypoints/
    WXT background, popup, dashboard, content, unlisted script, and offscreen entrypoints

src/app/
    composition roots, message bus, repositories, and UI or content bootstraps

src/features/
    use-case modules for monitoring, realtime, proposals, notifications, downloads, offscreen, backup, and settings

src/entities/
    domain models, defaults, AI provider contracts, URL helpers, and runtime state helpers

src/platforms/
    Mostaql, Khamsat, and Nafezly adapters, selectors, HTML parsers, feeds, and content UI

src/shared/
    browser wrappers, extension storage modules, i18n dictionaries, DOM helpers, parsing helpers, and challenge detection
```

## Runtime model

Each browser context loads a dedicated entrypoint and communicates over validated message contracts or extension storage.

| Runtime context           | Entrypoint                                                                                         | Main responsibilities                                                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Background worker         | `entrypoints/background.ts`                                                                        | Bootstraps extension storage, owns alarms, connects to the SignalR backend, runs polling, dispatches notifications, manages downloads, and handles runtime messages. |
| Popup page                | `entrypoints/popup/`                                                                               | Displays monitoring statistics, manual check button, notification toggle, language switcher, unread developer broadcasts, and a dashboard button.                    |
| Dashboard page            | `entrypoints/dashboard/`                                                                           | Manages settings, filters, prompts, proposal template, language switcher, backup import and export, tracked projects, and the Mostaql bid tracker.                   |
| Platform content scripts  | `entrypoints/mostaql.content/`, `entrypoints/khamsat.content/`, and `entrypoints/nafezly.content/` | Mounts page-specific UI, extracts proposal context, queues autofill drafts, and tracks projects.                                                                     |
| ChatGPT bridge script     | `entrypoints/chatgpt-bridge.ts`                                                                    | Runs as an unlisted script injected on demand by `browser.scripting.executeScript` after the user grants ChatGPT host permission.                                    |
| Chrome offscreen document | `entrypoints/offscreen/`                                                                           | Plays notification audio, parses fetched platform HTML with `DOMParser`, and creates or revokes ZIP object URLs.                                                     |
| Firefox local task path   | `src/features/offscreen/manager.ts`                                                                | Runs the same offscreen task contract directly inside the background context.                                                                                        |

`wxt.config.ts` maps the dashboard entrypoint to `options_ui.page: "dashboard.html"` with `open_in_tab: true`. It also registers the `stripSignalRInvalidPureAnnotations()` Vite plugin to strip invalid `/*#__PURE__*/` comments inside `@microsoft/signalr/dist/esm/Utils.js`.

## Chrome and Firefox MV3 differences

The generated manifest and task runtime differ between Chrome and Firefox.

In Chrome builds, these behaviors apply.

- `wxt.config.ts` adds the `offscreen` permission and sets `minimum_chrome_version` to `"120"`.
- `entrypoints/offscreen/index.html` declares `<meta name="wxt.include" content='["chrome"]' />` so only Chrome bundles the document.
- `createOffscreenManager()` runs in `document` mode and creates `/offscreen.html` with reasons `AUDIO_PLAYBACK`, `BLOBS`, and `DOM_PARSER`.

In Firefox builds, these behaviors apply.

- `wxt.config.ts` omits the `offscreen` permission and removes the `offscreen` entrypoint in the `entrypoints:found` hook.
- `wxt.config.ts` sets `browser_specific_settings.gecko.id` to `rasid@mostaql-notifier`, `strict_min_version` to `"140.0"`, `gecko_android.strict_min_version` to `"142.0"`, and `data_collection_permissions.required` to `["websiteContent"]`.
- `wxt.config.ts` declares `optional_permissions` alongside `optional_host_permissions` for Gecko compatibility.
- `createBackgroundApp()` registers local handlers for `downloads.create-zip-url` and `downloads.revoke-object-url`, while audio and HTML parsing register their own local handlers through `OffscreenManager`.

Both browsers include `alarms`, `downloads`, `notifications`, `scripting`, and `storage` in `permissions`. Both include `https://mostaql.com/*`, `https://khamsat.com/*`, `https://nafezly.com/*`, `https://rasid.runasp.net/*`, and `http://localhost/*` in `host_permissions`.

## Background role

`createBackgroundApp()` in `src/app/background/create-background-services.ts` composes the background runtime.

- `ExtensionStorage` backed by `browser.storage.local` and `browser.storage.session`.
- Notification service with click handling, language sync, and payload cleanup.
- Download cleanup service for ZIP Blob object URL revocation.
- Offscreen or local task manager.
- Platform monitoring HTML parser and monitoring adapters for Mostaql, Khamsat, and Nafezly.
- Proposal template catalog and proposal generator with optional direct AI provider loading only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.
- SignalR manager for realtime events, lease rotation, and alarm-driven polling fallback.
- Serialized `ingestionQueue` for scheduled polling and realtime job batches, plus `inFlightManualScan` deduplication for user-initiated checks.
- Background runtime message handlers wired through `registerBackgroundRuntimeMessageBus()`.

## Popup and dashboard roles

The popup and dashboard obtain typed repositories from `src/app/repositories/browser-repositories.ts`.

- The popup uses `createPopupRepositories()`, which exposes `monitoringRepository` and `extensionStorage` for statistics, notification toggles, language updates, and reading or dismissing `adminMessages`.
- The dashboard uses `createBrowserRepositories()`, which exposes backup, monitoring, prompt, proposal, settings, and tracking repositories alongside `extensionStorage`.
- Both pages default to Arabic (`ar`, right to left) in HTML. Users can switch either page to English (`en`, left to right) through `src/shared/i18n/` and its page translator.

## Content script role

Each platform content script calls `bootstrapPlatformContent()` and `bootstrapPlatformAutofill()` with its platform adapter and `createPlatformContentRepositories()`.

- `bootstrapPlatformContent()` resolves the current `PlatformPage`, mounts matching UI contributions, retries deferred mounts using `[250, 750, 1500, 3000]` ms delays, and observes adapter-scoped DOM targets.
- `bootstrapPlatformAutofill()` watches project pages for queued drafts and re-arms on storage updates. After applying a draft, it stops polling and disconnects its observer.
- `createPlatformContentServices()` clamps AI context fields and bridge prompts before sending messages to the background worker.

## Data boundaries

Each boundary enforces validation or isolation between browser contexts.

| Boundary                   | Mechanism                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Persistent extension state | `browser.storage.local` through `createExtensionStorage()` and module-level normalizers.                                                                     |
| Direct AI API key          | `browser.storage.session` under `aiApiKeySecret`, used only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.                                                         |
| Runtime actions            | Sender classification and request and response validators in `src/app/background/background-message-bus.ts` and `src/app/background/background-messages.ts`. |
| Offscreen tasks            | Envelope, sender, payload, and response validators in `src/features/offscreen/manager.ts`.                                                                   |
| Platform DOM logic         | Isolated under `src/platforms/mostaql/`, `src/platforms/khamsat/`, and `src/platforms/nafezly/`.                                                             |
| Direct AI network calls    | Provider adapters under `src/entities/ai/providers/`, loaded only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.                                                   |
| Localization state         | `src/shared/i18n/` with `Object.hasOwn()` lookup guards and live `browser.storage.onChanged` updates.                                                        |
| Developer broadcasts       | `AdminMessageReceived` SignalR payloads deduplicated by ID and stored under `adminMessages`.                                                                 |

## Related documents

- [Runtime data flow](03-runtime-data-flow.md)
- [Low-level design](04-low-level-design.md)
- [Module boundaries](05-module-boundaries.md)
