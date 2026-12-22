# Source reference: entrypoints

This snapshot reflects commit `c6bc9ec` and package version `1.3.1` as of `2026-12-22`.

All files in this document live under `entrypoints/` and wire WXT build targets to `src/app/`.

These test files cover the entrypoints.

- `tests/e2e/chrome/extension-smoke.spec.ts` loads the built Chrome extension and tests the worker, popup, dashboard, and a fixture content page.
- `tests/e2e/chrome/end-to-end-workflows.spec.ts` covers end-to-end extension workflows with local fixtures.
- `tests/e2e/chrome/dashboard-screenshots.spec.ts` verifies Arabic and English dashboard layouts and captures screenshots.
- `tests/e2e/firefox/manifest-smoke.test.ts`, `tests/e2e/firefox/generated-pages.spec.ts`, and `tests/e2e/firefox/web-ext-run-smoke.test.ts` cover Firefox manifest and page checks.

## `entrypoints/background.ts`

This WXT module background entrypoint (`type: 'module'`) boots the background app and registers lifecycle, alarm, and message listeners.

| Function                           | Purpose                                                         | Inputs                      | Outputs | Side effects, errors, and security                                                                                           |
| ---------------------------------- | --------------------------------------------------------------- | --------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `runTask(label, task)`             | Runs an async task and logs failures with a label.              | label string, async closure | `void`  | Catches rejections and logs to `console.error`.                                                                              |
| `main()` inside `defineBackground` | Restricts session storage, builds app, and registers listeners. | none                        | `void`  | Calls `restrictBrowserSessionStorageToTrustedContexts()`, registers notification, download, lifecycle, alarm, and bus hooks. |

This entrypoint listens on `browser.runtime.onInstalled`, `browser.runtime.onStartup`, and `browser.alarms.onAlarm`.

## `entrypoints/chatgpt-bridge.ts`

This WXT unlisted script has no static manifest match rules. The background handler injects `/chatgpt-bridge.js` into `chatgpt.com` or `chat.openai.com` with `browser.scripting.executeScript` after optional host permission approval.

Its `main()` function calls `createChatGptBridgeRepositories()` and passes only `proposalRepository` to `initChatgptBridge()`.

## Platform content entrypoints

Each platform entrypoint imports its stylesheet, initializes stored language with `void initStorageLanguage()`, creates narrowed content repositories, and starts both `bootstrapPlatformContent()` and `bootstrapPlatformAutofill()`.

| Entrypoint file                        | Match source             | Run timing      | Stylesheet                              |
| -------------------------------------- | ------------------------ | --------------- | --------------------------------------- |
| `entrypoints/mostaql.content/index.ts` | `mostaqlAdapter.matches` | `document_idle` | `entrypoints/mostaql.content/style.css` |
| `entrypoints/khamsat.content/index.ts` | `khamsatAdapter.matches` | `document_idle` | `entrypoints/khamsat.content/style.css` |
| `entrypoints/nafezly.content/index.ts` | `nafezlyAdapter.matches` | `document_idle` | `entrypoints/nafezly.content/style.css` |

All three stylesheets define reduced-motion rules under `@media (prefers-reduced-motion: reduce)`. The Khamsat and Nafezly stylesheets also include explicit `[dir='rtl']` and `[dir='ltr']` rules for their panels.

## `entrypoints/popup/index.html`

This Arabic RTL HTML shell loads `./main.ts` and defines these element IDs.

- Header and branding use `popupPageTitle`, `popupBrandTitle`, `popupBrandTagline`, `langToggleBtn`, and `langToggleText`.
- The admin banner uses `adminMessagesBanner`, `adminMessagesTitle`, `adminMessagesBadge`, `dismissAdminMessageBtn`, `adminMessageText`, `adminMessageLink`, and `adminMessageLinkText`.
- Statistics and status use `statsPanelSection`, `todayCountLabel`, `todayCount`, `totalSeenLabel`, `totalSeen`, and `lastCheck`.
- Actions and feedback use `mainActionsSection`, `open-dashboard-btn`, `openDashboardBtnText`, `checkNowBtn`, `checkNowBtnText`, `toggleNotificationsBtn`, `toggleNotificationsBtnText`, `checkConnectionBtn`, `checkConnectionBtnText`, and `connectionReport`.
- Footer links use `footerMostaqlLink`, `footerKhamsatLink`, and `footerNafezlyLink`.

## `entrypoints/popup/main.ts`

This script calls `createPopupRepositories()` and passes `monitoringRepository`, `adminMessages`, and `language` callbacks to `bootstrapPopup()`. It waits for `DOMContentLoaded` when `document.readyState === 'loading'`.

## `entrypoints/dashboard/index.html`

This Arabic RTL dashboard and options shell loads `./main.ts`. It contains:

- Sidebar navigation tabs (`overview`, `bids-tracker`, `filters`, `prompts`, `proposals`, and `settings`), `#systemToggle`, and `#langToggleBtn`.
- Overview cards and `#recentProjectsList`.
- Mostaql bid tracker summary cards, `#bidsStatusGrid`, and `#bidsTimelineList`.
- Filter inputs, platform toggles, and category toggles.
- Prompt list `#promptsList` and accessible editor dialog `#promptModal`.
- Proposal quick template textarea `#proposalTemplate`.
- Language selector `#settingsLanguageSelect`, AI mode selector, `#aiDirectSettingsMount`, `#aiBridgeSettings`, `#grantChatGptPermissionBtn`, `#chatGptPermissionStatus`, polling interval, notification mode, quiet hours, diagnostics buttons, and backup controls.
- Sticky footer with `#saveStatus` and `#saveAllBtn`.

## `entrypoints/dashboard/main.ts`

This script calls `createBrowserRepositories()` and passes all repositories to `bootstrapDashboard(document, repositories)`. It waits for `DOMContentLoaded` when `document.readyState === 'loading'`.

## `entrypoints/offscreen/index.html`

This Chrome-only offscreen document declares `<meta name="wxt.include" content='["chrome"]' />` and loads `./main.ts`. `wxt.config.ts` removes the `offscreen` entrypoint from Firefox builds inside the `entrypoints:found` hook.

## `entrypoints/offscreen/main.ts`

This script invokes `initOffscreen()` at top level to register the offscreen RPC listener.

These documents cover related messaging and background details.

- [Runtime messaging](../../07-runtime-messaging.md)
- [App background reference](app-background.md)
- [Realtime, notifications, and downloads](features-realtime-notifications-downloads.md)
