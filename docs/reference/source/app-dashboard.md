# Source reference: app dashboard

This snapshot reflects commit `c6bc9ec` and package version `1.3.1` as of `2026-12-22`.

All modules in this document run in the extension dashboard and options page.

## `src/app/dashboard/index.ts`

This module composes the dashboard controllers, loads initial state, switches active language, and cleans up timers on unload.

### Exports

- `bootstrapDashboard(root = document, deps)`.

### Functions

| Function                                         | Purpose                                                                  | Inputs                                | Outputs             | Side effects, errors, and security                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------- |
| `getElement(root, id)`                           | Looks up a typed element by ID.                                          | document, element ID                  | element or `null`   | DOM helper.                                                                                  |
| `formatLastCheckTime(value)`                     | Formats `stats.lastCheck` using `formatTime()`.                          | date string, `null`, or `undefined`   | string              | Returns `'-'` when missing or invalid.                                                       |
| `updateOverviewStats(root, stats, trackedCount)` | Updates overview counter elements.                                       | document, stats object, tracked count | `void`              | Writes `textContent` on `stat-today`, `stat-total`, and `stat-last-time`.                    |
| `createDashboardApp(root, deps)`                 | Builds subcontrollers and returns `{ init, destroy }`.                   | document, `DashboardDependencies`     | `{ init, destroy }` | Wires connection, tracked projects, settings, prompts, bid tracker, and tab controllers.     |
| `refreshLocalizedViews(lang)` inner              | Reapplies translations and refreshes visible dashboard sections.         | `AppLanguage`                         | `Promise<void>`     | Updates `#settingsLanguageSelect`, overview, projects, prompts, connection, and loaded bids. |
| `loadData()` inner                               | Loads overview, settings, tracked projects, template, prompts, and lang. | none                                  | `Promise<void>`     | Calls `setLanguage()` and `applyDashboardTranslations()` before rendering state.             |
| `init()` inner                                   | Binds controllers, language toggle button, and initial loads.            | none                                  | `Promise<void>`     | Toggles `'ar'` and `'en'` on `#langToggleBtn`, persists via settings repository, refreshes.  |
| `destroy()` inner                                | Stops dashboard timers.                                                  | none                                  | `void`              | Calls `bidTracker.destroy()` and `settingsForm.destroy()`.                                   |
| `bootstrapDashboard(root, deps)`                 | Starts the dashboard app and binds `beforeunload` cleanup.               | optional document, dependencies       | `void`              | Calls `app.init()` and attaches a once-only `beforeunload` listener calling `app.destroy()`. |

`DashboardDependencies` accepts picked methods from `backupRepository`, `monitoringRepository`, `promptRepository`, `proposalRepository`, `settingsRepository` (with optional `getLanguage` and `setLanguage`), and `trackingRepository`.

## `src/app/dashboard/i18n.ts`

This module applies Arabic and English translations across the dashboard DOM.

### Exports

- `applyDashboardTranslations(root, lang)`.

This module applies these updates to the dashboard DOM.

- Sets `root.documentElement.lang` and `root.documentElement.dir` via `getDirection(lang)`.
- Sets `root.title` to `t('app.dashboard_title')`.
- Translates sidebar labels, language button text, overview, bids tracker, filters, prompts, proposals, settings, sticky footer, and prompt modal strings.
- Clears `dataset.unsafeDirectHelp` on `#aiExecutionModeHelp` when rewriting its text so `settings.ts` can re-append unsafe direct-mode help text when enabled.
- Uses `textContent`, `createElement`, and `createTextNode` instead of raw HTML strings.

## `src/app/dashboard/settings.ts`

This module manages settings, validation, ChatGPT and unsafe direct-AI host permissions, global monitoring toggle, test diagnostics, language selection, and JSON backup import and export.

### Constants

This module defines these constants.

- `PLATFORM_FIELD_IDS` maps `mostaql`, `khamsat`, and `nafezly` to their checkbox IDs.
- `SUPPORTED_BACKUP_SCHEMA_VERSION = 1`.
- `MAX_BACKUP_IMPORT_BYTES = 5 * 1024 * 1024`.
- `BACKUP_RECOGNIZED_KEYS` lists `settings`, `seenJobs`, `recentJobs`, `stats`, `trackedProjects`, `prompts`, `proposalTemplate`, `notificationsEnabled`, `runtime`, `mostaql_pending_autofill`, `khamsat_pending_autofill`, and `nafezly_pending_autofill`.
- `LEGACY_SENSITIVE_BACKUP_KEYS` lists `aiApiKeySecret` and `pendingChatGptPrompt`.

Unsafe direct AI controls render only when `import.meta.env.WXT_ENABLE_UNSAFE_DIRECT_AI === 'true'`.

### Exports

- `createSettingsForm(root, options)` returning `{ apply, bind, destroy, showSaveStatus }`.

### Functions

| Function                                               | Purpose                                                                     | Inputs                               | Outputs             | Side effects, errors, and security                                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------------------- | ------------------------------------ | ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `isRecord(value)`                                      | Checks for a non-null, non-array object.                                    | unknown                              | type guard          | Used by backup validation.                                                                                  |
| `countArrayItems(value)`                               | Returns array length or `0`.                                                | unknown                              | number              | Used in backup import summaries.                                                                            |
| `countObjectItems(value)`                              | Returns object key count or `0`.                                            | unknown                              | number              | Used in backup import summaries.                                                                            |
| `renderUnsafeDirectAiControls()` inner                 | Injects direct provider fields when the unsafe build flag is enabled.       | none                                 | `void`              | Adds `direct` option, warning text, provider, model, password API key, and system prompt fields.            |
| `ensureUnsafeDirectHelpText()` inner                   | Restores unsafe direct-mode warning text after translation updates.         | none                                 | `void`              | Checks `dataset.unsafeDirectHelp` on `#aiExecutionModeHelp`.                                                |
| `showSaveStatus(message, tone, autoHide)` inner        | Updates `#saveStatus` with tone, `aria-live`, and optional 3,500 ms timer.  | message, tone, auto-hide boolean     | `void`              | Uses `'assertive'` for errors and `'polite'` otherwise.                                                     |
| `setButtonBusy(button, busy)` inner                    | Sets `disabled` and `aria-busy` on a button.                                | button or `null`, boolean            | `void`              | Prevents duplicate async clicks.                                                                            |
| `updateAiFieldsVisibility(mode)` inner                 | Toggles bridge and direct settings visibility, `disabled`, and `required`.  | `AiExecutionMode`                    | `void`              | Keeps direct controls disabled unless `unsafeDirectAiEnabled` is true and mode is `'direct'`.               |
| `validateAiChatUrl(field)` inner                       | Validates that the bridge URL uses `https:` on an allowed ChatGPT host.     | `HTMLInputElement`                   | `void`              | Calls `setCustomValidity()` on invalid input.                                                               |
| `validateDirectAiFields()` inner                       | Requires non-empty model and API key in direct mode.                        | none                                 | `void`              | Calls `setCustomValidity()` on `#aiModel` and `#aiApiKey`.                                                  |
| `activateTabForField(field)` inner                     | Switches to the tab panel containing an invalid hidden field.               | `FormField`                          | `void`              | Clicks the matching `.nav-item[aria-controls=...]` button so `reportValidity()` can focus the field.        |
| `validateSettingsForm()` inner                         | Validates all `.form-control` fields outside `#promptModal`.                | none                                 | boolean             | Enforces polling bounds `[1, 30]`, activates hidden tabs on failure, and marks `aria-invalid`.              |
| `apply(settings)` inner                                | Populates dashboard fields from settings and checks ChatGPT permission.     | partial `ExtensionSettings`          | `void`              | Updates AI field visibility and calls `updateChatGptPermissionStatus()`.                                    |
| `collectSettings(baseSettings)` inner                  | Reads DOM controls into an `ExtensionSettings` object.                      | optional partial `ExtensionSettings` | `ExtensionSettings` | Forces `'bridge'` when the unsafe flag is off. Preserves `sound` and `minClientAge`.                        |
| `ensureDirectAiPermissionBeforeSave(settings)` inner   | Requests optional host permission for the selected direct AI provider.      | provider mode and ID                 | `Promise<boolean>`  | Calls `requestAiProviderHostPermission()`. Blocks save if denied.                                           |
| `ensureChatBridgePermissionBeforeSave(settings)` inner | Checks or requests optional ChatGPT host permission before saving.          | mode and chat URL                    | `Promise<boolean>`  | Calls `hasChatBridgePermission()` and `requestChatBridgePermission()`. Blocks save if denied or errored.    |
| `updateChatGptPermissionStatus(chatUrl?)` inner        | Displays whether ChatGPT host permission is granted or required.            | optional URL string                  | `Promise<void>`     | Updates `#chatGptPermissionStatus` using `t()`.                                                             |
| `saveAll(button?)` inner                               | Validates, checks permissions, saves, updates alarm, and syncs SignalR.     | optional button                      | `Promise<void>`     | Sends `requestUpdateAlarm()`, then `requestDisconnectSignalR()` or `requestReconnectSignalR()`.             |
| `toggleSystemEnabled(input)` inner                     | Saves the global monitoring switch and notifies the background.             | `HTMLInputElement`                   | `Promise<void>`     | Reverts checkbox only when storage write fails before `requestUpdateAlarm()`.                               |
| `exportBackup(button?)` inner                          | Exports backup JSON as `rasid_backup_<YYYY-MM-DD>.json`.                    | optional button                      | `Promise<void>`     | Creates a `Blob` URL, triggers a temporary anchor click, and revokes the URL in `finally`.                  |
| `createBackupImportSummary(snapshot)` inner            | Validates schema version and recognized keys and builds a confirm prompt.   | unknown JSON value                   | string              | Throws on unsupported version or unrecognized payload. Flags legacy keys and API keys.                      |
| `isSupportedBackupFile(file)` inner                    | Requires a `.json` filename and size at most 5 MiB.                         | `File`                               | boolean             | Guard before `FileReader.readAsText()`.                                                                     |
| `importBackup(event)` inner                            | Reads, confirms, imports, resyncs background, and reloads after 900 ms.     | input change event                   | `void`              | Uses `FileReader` and `window.confirm`. Resyncs alarm and SignalR state after import.                       |
| `handleGrantChatGptPermission(button)` inside `bind`   | Validates `#aiChatUrl` and requests optional ChatGPT host permission.       | `HTMLButtonElement`                  | `Promise<void>`     | Updates `#chatGptPermissionStatus` and save status toast.                                                   |
| `bind()` inner                                         | Wires save, diagnostics, toggle, AI mode, URL, language, and backup events. | none                                 | `void`              | Logs elapsed time for `testNotificationBtn` and `testSoundBtn`. Calls `onLanguageChanged` on select change. |
| `destroy()` inner                                      | Clears the status hide timer.                                               | none                                 | `void`              | Cleanup on page unload.                                                                                     |

## `src/app/dashboard/prompts.ts`

This module manages the prompt template card list and the accessible prompt editor modal.

### Exports

- `createPromptManager(root, options)` returning `{ bind, render }`.

### Functions

| Function                                        | Purpose                                                              | Inputs                          | Outputs          | Side effects, errors, and security                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------- | ------------------------------- | ---------------- | ---------------------------------------------------------------------------------------- |
| `createPromptEmptyState()` inner                | Builds the localized empty state paragraph.                          | none                            | paragraph        | Uses `t('prompts.empty')`.                                                               |
| `createIconButton(...)` inner                   | Builds an edit or delete icon button with `data-index` and ID.       | prompt, index, classes, label   | button           | Sets `aria-label`, `title`, and `data-prompt-id`.                                        |
| `createPromptCard(prompt, index)` inner         | Renders one prompt card using `textContent`.                         | `PromptTemplate`, index         | `HTMLDivElement` | Escapes nothing because it writes text nodes only.                                       |
| `setBackgroundInert(isInert)` inner             | Sets `inert` and `aria-hidden` on `.dashboard-container`.            | boolean                         | `void`           | Keeps keyboard and screen-reader focus inside the open modal.                            |
| `getFocusableModalElements()` inner             | Finds visible, enabled focus targets inside `#promptModal`.          | none                            | element array    | Used for the Tab focus trap.                                                             |
| `clearFieldError()` and `setFieldError()` inner | Toggle custom validity, `aria-invalid`, and field error text.        | field, error element, message   | `void`           | Manages `#promptTitleError` and `#promptContentError`.                                   |
| `openModal(prompt?, index?)` and `closeModal()` | Show or hide `#promptModal` and manage focus restoration.            | optional prompt, optional index | `void`           | Sets `classList` `'hidden'`, `hidden`, and `aria-hidden` together in both directions.    |
| `editPrompt(index, promptId?)` inner            | Loads a prompt by `promptId` first, then array index, and edits it.  | index, optional ID              | `Promise<void>`  | Reads `options.promptRepository.list()`.                                                 |
| `deletePrompt(index, promptId?)` inner          | Confirms and deletes a prompt by `promptId` first, then index.       | index, optional ID              | `Promise<void>`  | Uses `window.confirm(t('prompts.delete_confirm'))`.                                      |
| `saveFromModal()` inner                         | Validates fields, guards against duplicate clicks, and saves.        | none                            | `Promise<void>`  | Disables `#confirmSavePrompt` during save. Aborts if the target prompt no longer exists. |
| `handleModalKeydown(event)` inner               | Handles `Escape` close and `Tab` focus trapping while open.          | `KeyboardEvent`                 | `void`           | Returns immediately when `modal.hidden` is true.                                         |
| `render(prompts)` inner                         | Replaces `#promptsList` with prompt cards or the empty state.        | `PromptTemplate[]`              | `void`           | Text-only DOM updates.                                                                   |
| `bind()` inner                                  | Attaches modal, list delegation, input clear, and keydown listeners. | none                            | `void`           | Guards against duplicate binding via `isBound`.                                          |

## `src/app/dashboard/bid-tracker.ts`

This module loads Mostaql bid data, renders summary cards, status breakdowns, and a bid timeline with live countdown bars.

### Exports

- `createBidTracker(root)` returning `{ bind, destroy, initOnce, refresh, refreshIfLoaded }`.

### Functions

| Function                                    | Purpose                                                                | Inputs                        | Outputs         | Side effects, errors, and security                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------- | --------------- | -------------------------------------------------------------------------------------- |
| `getBidStatusConfig(statusKey)`             | Maps Arabic or English status names to icon, color, background, label. | status string                 | config object   | Uses `t('bids.status_plural.*')` labels.                                               |
| `createIcon(doc, iconClass)`                | Creates a Font Awesome icon element.                                   | document, icon class          | `HTMLElement`   | DOM helper.                                                                            |
| `createStateMessage(doc, options)`          | Creates a loading, empty, or error state block.                        | document, state options       | `HTMLElement`   | Text-only rendering with optional retry button.                                        |
| `createHelpText(doc, message)`              | Creates an empty status paragraph.                                     | document, message string      | `HTMLElement`   | Text-only rendering.                                                                   |
| `formatBidStatus(status)`                   | Localizes a bid status string when active language is English.         | status string or `null`       | string          | Returns the original string in Arabic mode.                                            |
| `resetSummaryCards()` inner                 | Resets the 4 summary card values to `'-'`.                             | none                          | `void`          | Updates DOM text nodes.                                                                |
| `showLoadingState()` and `showErrorState()` | Renders loading or error states in `#bidsTimelineList`.                | optional error message        | `void`          | Error state includes a `.btn-retry-bids` button.                                       |
| `getCountdownColor(percentage)`             | Maps window elapsed percentage to a CSS variable color.                | number                        | color string    | Pure helper.                                                                           |
| `formatCountdown(msLeft)`                   | Formats remaining time as `Xd HHh MMm` or `HH:MM:SS`.                  | milliseconds                  | string          | Returns `t('bids.available_now')` when `msLeft <= 0`.                                  |
| `getStatusCssClass(status)`                 | Maps Arabic or English status text to a CSS modifier class.            | status string or `null`       | string          | Returns `bid-status-completed`, `bid-status-rejected`, or `bid-status-pending`.        |
| `renderSummary(stats, homepageStats)` inner | Writes total, today, available slots, and next available text.         | tracker stats, homepage stats | `void`          | Uses `t('bids.days_hours')`, `t('bids.hours_only')`, and `t('bids.available_now')`.    |
| `renderStatusCards(byStatus, total)` inner  | Renders status distribution cards with rounded percentages.            | status count map, total       | `void`          | Shows `t('bids.no_status_data')` when empty.                                           |
| `renderTimeline(bids)` inner                | Renders bid items with sanitized links, dates, progress, countdowns.   | `MostaqlTimelineBid[]`        | `void`          | Validates links via `normalizeSupportedPlatformUrl()`. Formats dates in UTC.           |
| `clearCountdowns()` inner                   | Stops the 1,000 ms countdown interval.                                 | none                          | `void`          | Clears `countdownTimer`.                                                               |
| `startCountdowns()` inner                   | Updates countdown text and progress bars every 1,000 ms.               | none                          | `void`          | Computes remaining time from `dataset.expiresAt` and stops when zero items are active. |
| `load()` inner                              | Calls `loadMostaqlBidTrackerData()` and ignores stale responses.       | none                          | `Promise<void>` | Tracks `loadSequence` so overlapping refreshes cannot overwrite newer results.         |
| `initOnce()` inner                          | Loads bid data only if `isLoaded` is false.                            | none                          | `Promise<void>` | Called when opening the bids tracker tab.                                              |
| `refresh()` and `refreshIfLoaded()` inner   | Reloads bid data unconditionally or only after a previous load.        | none                          | `Promise<void>` | Clears countdowns before reloading.                                                    |
| `bind()` and `destroy()` inner              | Wires refresh and retry clicks, and clears timers on destroy.          | none                          | `void`          | Uses `isBound` to avoid duplicate listeners.                                           |

## `src/app/dashboard/connection.ts`

This module updates the overview connection status card.

### Exports

- `createConnectionStatusPanel(root, deps)` returning `{ load }`.

The connection status panel follows these rules.

- `setStatusIcon(root, container, tone, iconClass)` replaces the icon inside `#connection-status-icon`.
- `load()` reads `monitoringRepository.getOverview()` and sets `#stat-connection` using `t('overview.status.*')` for polling, connected, fallback via `isSignalRFallbackState()`, or disconnected states.

## `src/app/dashboard/projects.ts`

This module renders up to 7 tracked projects in the overview tab and launches quick autofill tabs.

### Exports

- `createTrackedProjectsPanel(root, deps)` returning `{ bind, render }`.

The tracked projects panel follows these rules.

- `formatDashboardProjectStatus(status)` maps Arabic and English statuses when English mode is active.
- `createTrackedProjectCard(job)` validates URLs with `normalizeSupportedPlatformUrl()`, resolves platform ID with `resolvePlatformId()`, localizes platform name with `t('popup.marketplaces.*')`, and adds a `.btn-apply-autofill` link.
- `bind()` intercepts `.btn-apply-autofill` clicks, queues an autofill draft with `parseBudgetFloor()`, `parseDurationDays()`, and `getQuickTemplate()`, and opens the tab with `browser.tabs.create()`.
- `render(jobs)` renders `jobs.slice(0, 7)` or the empty state paragraph.

## `src/app/dashboard/tabs.ts`

This module controls the sidebar tab list and keyboard navigation.

### Exports

- `createTabController(root, options)` returning `{ bind, activateTab }`.

The tab controller follows these rules.

- `activateTab(tabId)` toggles `.hidden`, `hidden`, and `aria-hidden` on `.tab-container` panels and updates `.active`, `aria-selected`, and roving `tabIndex` on `.sidebar-nav .nav-item` buttons.
- `bind()` maps `ArrowRight` and `ArrowLeft` according to `documentElement.getAttribute('dir') === 'ltr'`, supports `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, and Space, and activates `'overview'`.

## Stylesheets

| File                                   | Purpose                                                                                                                           |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/dashboard/dashboard.css`      | Main layout, controls, tabs, modal, `[dir='ltr']` overrides, reduced-motion rules, and the Cairo Google Font `@import` on line 1. |
| `src/app/dashboard/dashboard-bids.css` | Bid tracker summary, status grid, timeline, progress bar, and countdown styles.                                                   |

These documents cover related UI and proposal details.

- [Popup and dashboard UI](../../11-ui-popup-dashboard.md)
- [Proposals feature reference](features-proposals.md)
