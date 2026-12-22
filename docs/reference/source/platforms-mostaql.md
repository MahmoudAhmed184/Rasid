# Mostaql platform source reference

This reference describes `src/platforms/mostaql` and its theme variables in `entrypoints/mostaql.content/style.css` at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22. These modules run in background monitoring, the Mostaql content script, and the dashboard bid tracker.

## `src/platforms/mostaql/index.ts`

This module re-exports the public Mostaql symbols. It defines no functions. The module exports these symbols:

- `mostaqlAdapter`
- `createMostaqlMonitoringAdapter`
- `parseMostaqlListingHtml`
- `parseMostaqlProjectHtml`

## `src/platforms/mostaql/feeds.ts`

This module defines `MOSTAQL_FEEDS`, keyed by `JobCategory`. It defines no functions.

- `development` is `'https://mostaql.com/projects?category=development&sort=latest'`.
- `ai` is `'https://mostaql.com/projects?category=ai-machine-learning&sort=latest'`.
- `all` is `'https://mostaql.com/projects?sort=latest'`.

## `src/platforms/mostaql/monitoring.ts`

This module builds the background monitoring adapter for Mostaql.

| Function                                     | Summary                                 | Inputs                         | Outputs                     | Side effects                                                                                                                                                                         |
| -------------------------------------------- | --------------------------------------- | ------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `createMostaqlMonitoringAdapter(htmlParser)` | Creates the Mostaql monitoring adapter. | `PlatformMonitoringHtmlParser` | `PlatformMonitoringAdapter` | Sets `debugProbeUrl` to `MOSTAQL_FEEDS.all` and `hydrationDelayMs` to `3000`. Returns `[MOSTAQL_FEEDS.all]` when `settings.all !== false`, otherwise returns enabled category feeds. |

## `src/platforms/mostaql/html-parser.ts`

This module parses fetched Mostaql listing HTML and project detail HTML.

| Function                          | Summary                                                         | Inputs           | Outputs                       | Side effects, errors, and security                                                                                                                                               |
| --------------------------------- | --------------------------------------------------------------- | ---------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parseDocument(html)`             | Creates a sanitized DOM `Document`.                             | HTML string      | `Document`                    | Calls `parseSafeDocument()` from `src/shared/dom/safe-html.ts`.                                                                                                                  |
| `resolveMostaqlProjectUrl(href)`  | Normalizes a Mostaql project URL.                               | `href` or `null` | URL string or `null`          | Requires `https://mostaql.com` and `/project/<id>` or `/projects/<id>`.                                                                                                          |
| `extractMostaqlProjectId(url)`    | Extracts the numeric project ID from a normalized URL.          | URL string       | ID string or `null`           | Matches `/projects?/(\d+)`.                                                                                                                                                      |
| `extractMostaqlProjectLink(item)` | Finds the best project link inside a listing item.              | `Element`        | Link, URL, and ID or `null`   | Skips `/create` and `template=` links. Prefers links with non-empty text.                                                                                                        |
| `parseMostaqlListingHtml(html)`   | Parses modern rows, table rows, and fallback project links.     | HTML string      | `JobRecord[]`                 | Deduplicates by ID. Converts `YYYY-MM-DD HH:mm(:ss)` attributes to UTC ISO strings and parses relative times with `parseJobPostedAt()`. Defaults missing budget to `'غير محدد'`. |
| `parseMostaqlProjectHtml(html)`   | Parses project status, metadata, description, client, and time. | HTML string      | Partial `JobRecord` or `null` | Reads `communications`, `hiringRate`, `duration`, `budget`, `registrationDate`, `clientName`, and UTC-normalized `postedAt`.                                                     |

## `src/platforms/mostaql/adapter.ts`

This module exports `mostaqlAdapter`, the `PlatformAdapter` implementation for Mostaql. It defines these constants:

- `MOSTAQL_MATCHES` is `['https://mostaql.com/*']`.
- `MOSTAQL_AUTOFILLED_CLASS` is `'mostaql-autofilled'`.
- `PROJECT_PATH_PATTERN` is `/^\/projects?\/(\d+)/`.

| Function                                             | Summary                                             | Inputs                                | Outputs               | Side effects, errors, and security                                                                                                                                                                              |
| ---------------------------------------------------- | --------------------------------------------------- | ------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `normalizeText(value, fallback?)`                    | Trims string inputs with a fallback.                | Unknown value and fallback            | String                | Pure helper.                                                                                                                                                                                                    |
| `normalizeProjectData(value)`                        | Sanitizes untyped extracted project data.           | Unknown value                         | `MostaqlProjectData`  | Normalizes strings, tags, and attachment objects.                                                                                                                                                               |
| `extractProjectData()`                               | Calls and normalizes `content/data.ts` extraction.  | None                                  | `MostaqlProjectData`  | Reads the live page DOM.                                                                                                                                                                                        |
| `getCurrentProjectId(url)`                           | Extracts the project ID from `url` or page runtime. | `URL`                                 | String                | Falls back to `getProjectId()` when the URL match is empty.                                                                                                                                                     |
| `findInput()`, `findTextarea()`, and `findElement()` | Return the first matching typed element.            | `ParentNode` or `Document`, selectors | Element or `null`     | Checks `instanceof` for input and textarea helpers.                                                                                                                                                             |
| `matchPage(url)`                                     | Classifies a Mostaql URL.                           | `URL`                                 | `PlatformPage`        | Recognizes `'project'`, `'message'`, `'profile'`, `'home'`, and `'other'`.                                                                                                                                      |
| `extractProposalSource(input)`                       | Builds the tracked project and AI context.          | Project page, `Document`, `URL`       | Source or `null`      | Defaults missing title to `'مشروع غير معنون'`. Computes `minBudget` from `parseBudgetFloor()` with `getBudgetFromPage()` fallback.                                                                              |
| `applyProposalAutofill(input)`                       | Fills amount, duration, and proposal fields.        | Project page, `Document`, draft       | `AutofillApplyResult` | Rejects mismatched `projectId`. Scopes lookups to `#add-proposal-form` before document fallback. Returns `'retry'` if required fields are absent. Calls `setFormControlValue()` and scrolls the form into view. |

The adapter registers four UI contributions:

- `mostaql.project` mounts the sidebar tracking, quick bid, AI dropdown, and project export buttons on `'project'` pages once `#project-meta-panel` exists.
- `mostaql.message` mounts the message export button on `'message'` pages once `#message-meta` exists.
- `mostaql.home` mounts the dashboard stats widget and monitored projects modal on `'home'` pages once `#project-states` exists.
- `mostaql.profile` mounts profile tools on `'profile'` pages once `.profile_card` or `#profile-sidebar` exists.

## `src/platforms/mostaql/selectors.ts`

This module exports `MOSTAQL_SELECTORS`, `queryFirst()`, and `queryAll()`. Selector groups cover `sidebar`, `project`, `autofill`, `messages`, `home`, `profile`, and `observation`. Both query helpers return `null` or a deduplicated element array.

## `src/platforms/mostaql/bid-tracker.ts`

This module fetches authenticated Mostaql bid pages, parses rendered rows, and calculates 30-day and 24-hour statistics. It defines these constants:

- `MOSTAQL_BID_WINDOW_MS` is `30 * 24 * 60 * 60 * 1000` milliseconds.
- `MOSTAQL_BID_DASHBOARD_MAX_PAGES` is `20`.
- `MOSTAQL_BID_PAGE_TIMEOUT_MS` is `10_000` milliseconds.
- `ITEMS_PER_PAGE` is `25`.

| Function                                                | Summary                                                          | Inputs                         | Outputs                   | Side effects, errors, and security                                                                                                              |
| ------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `fetchBidTrackerPage(fetchImpl, pageNumber, timeoutMs)` | Fetches one JSON page from `https://mostaql.com/dashboard/bids`. | Fetch, page number, timeout    | `BidPageResponse`         | Sends `credentials: 'include'`, `Accept: application/json`, `X-Requested-With: XMLHttpRequest`, and an abort timeout.                           |
| `parseMostaqlBidRow(renderedHtml)`                      | Parses one `tr.bid-row` HTML fragment.                           | HTML string                    | Bid item or `null`        | Uses `queryHtmlFragment()` with `context: 'table-body'` and validates URLs with `resolvePlatformUrl()`.                                         |
| `processBidPage(pageData)`                              | Extracts bid items from `pageData.collection`.                   | `BidPageResponse`              | Bid items                 | Handles string rows and objects with `id` and `rendered` fields.                                                                                |
| `fetchMostaqlBidRows(options?)`                         | Fetches paginated bid rows up to `maxPages`.                     | Optional fetch, pages, timeout | Bid items                 | Computes page count from `firstPage.count / 25`. Keeps already fetched rows if a page after page 1 fails.                                       |
| `parseMostaqlBidDatetime(value)`                        | Parses `Date` values, `YYYY-MM-DD HH:mm(:ss)` strings, or dates. | Unknown value                  | `Date` or `null`          | Interprets `YYYY-MM-DD` strings without timezone offsets as UTC.                                                                                |
| `normalizeStatusLabel(rawStatus)`                       | Normalizes Arabic bid status labels.                             | Status string or `null`        | String                    | Maps labels to `'مكتمل'`, `'مستبعد'`, `'مُغلق'`, `'بانتظار الموافقة'`, or the trimmed input.                                                     |
| `computeMostaqlBidTrackerStats(allBids, options?)`      | Computes 30-day totals, today count, and next available slot.    | Bid list and optional `now`    | `MostaqlBidTrackerStats`  | Skips bids with unparseable or future dates. Sorts `bids` oldest-first by descending `ageMs`.                                                   |
| `computeMostaqlBidStatusStats(allBids, options?)`       | Computes overall, 30-day, and 24-hour status buckets.            | Bid list and optional `now`    | `MostaqlBidStatusStats`   | Counts invalid dates on 30-day and 24-hour buckets and sorts `uniqueStatuses` with Arabic locale collation.                                     |
| `loadMostaqlBidStatusStats(options?)`                   | Fetches rows and returns status stats.                           | Optional load options          | `MostaqlBidStatusStats`   | Calls `fetchMostaqlBidRows()`.                                                                                                                  |
| `fetchHomepageStats(fetchImpl, timeoutMs?)`             | Scrapes available bid count from `https://mostaql.com/`.         | Fetch and optional timeout     | `MostaqlHomepageBidStats` | Uses `parseSafeDocument()`, `credentials: 'include'`, and default timeout `10_000` ms. Returns `{ available: '-' }` on failure or missing node. |
| `loadMostaqlBidTrackerData(fetchImpl?, timeoutMs?)`     | Loads homepage stats and bid rows concurrently.                  | Optional fetch and timeout     | `MostaqlBidTrackerData`   | Calls `fetchHomepageStats()` and `fetchMostaqlBidRows()` via `Promise.all()`.                                                                   |

## Content modules

### `src/platforms/mostaql/content/runtime.ts`

This module provides `isContextValid()` and `getProjectId()`. The `isContextValid()` helper verifies `browser.runtime.id` and `browser.storage`. The `getProjectId()` helper reads `window.location.pathname` against `/\/project[s]?\/(\d+)/`.

### `src/platforms/mostaql/content/data.ts`

This module extracts live and fetched Mostaql project data, bids, and the user's submitted proposal.

| Function                                      | Summary                                                          | Inputs                     | Outputs                  | Side effects, errors, and security                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------- | -------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------- |
| `resolveMostaqlUrl(href, baseUrl?)`           | Normalizes a URL on `mostaql.com`.                               | `href`, optional base URL  | URL string or `null`     | Validates against the Mostaql host allowlist.                                                             |
| `resolveMostaqlProjectUrl(href, baseUrl?)`    | Normalizes a project URL on `mostaql.com`.                       | `href`, optional base URL  | URL string or `null`     | Requires `/project/<id>` or `/projects/<id>`.                                                             |
| `extractProjectData()`                        | Extracts project metadata, client metrics, and attachments.      | None                       | `MostaqlProjectPageData` | Reads the live DOM.                                                                                       |
| `getProjectDescription()`                     | Reads the project brief and detail rows.                         | None                       | String                   | Reads `#projectDetailsTab` or `#project-brief`.                                                           |
| `getBudgetFromPage()`                         | Returns the lowest numeric value in the budget node.             | None                       | Number                   | Strips commas before matching numbers. Returns `0` when missing.                                          |
| `fetchDeepProjectData(url)`                   | Fetches and parses a project page with `parseSafeDocument()`.    | Project URL                | Remote data or `null`    | Calls `fetch(projectUrl)` only for validated Mostaql project URLs. Computes bidder `timeOffset` values.   |
| `extractProjectDetailsFull()`                 | Merges live extraction with optional deep fetch and text report. | None                       | Text and data or `null`  | Falls back to DOM description and bids when deep fetch returns `null`.                                    |
| `extractMyProposalFull(externalProjectData?)` | Extracts the current user's proposal text, price, and duration.  | Optional deep project data | Text and data or `null`  | Searches external bids by current user name before inspecting `#bidTab` and proposal candidate selectors. |

### `src/platforms/mostaql/content/project-sidebar.ts`

This module injects `#mostaql-ext-btn-container` into `#project-meta-panel` with tracking, quick bid, and AI prompt dropdown controls. It updates labels and direction on `onLanguageChange()`.

| Function                                              | Summary                                              | Inputs                       | Outputs                           | Side effects, errors, and security                                                                          |
| ----------------------------------------------------- | ---------------------------------------------------- | ---------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `injectTrackButton(services)`                         | Mounts Track, Quick Bid, and AI split buttons.       | `PlatformContentServices`    | `PlatformDisposer` or `undefined` | Calls tracking, prompt loading, quick bid, and proposal services. Cleans up modal and listeners on dispose. |
| `handleTrackClick(services, btn)`                     | Toggles project tracking state.                      | Services, button             | `Promise<void>`                   | Checks `isContextValid()`, toggles tracking, and switches button classes.                                   |
| `handleChatGptClick(services, promptId?)`             | Runs proposal generation for the selected prompt ID. | Services, optional prompt ID | Void                              | Opens the ChatGPT bridge in bridge mode or queues autofill in direct AI provider mode.                      |
| `setButtonTracked(btn)` and `setButtonUntracked(btn)` | Switch track button icon, label, and CSS class.      | `HTMLButtonElement`          | Void                              | Uses localized labels via `t()`.                                                                            |

Helpers `createIcon()`, `createActionText()`, `setActionButtonContent()`, `setInlineIconText()`, `setIconOnlyContent()`, and `stylePromptMenuButton()` build safe DOM nodes without HTML string injection.

### `src/platforms/mostaql/content/export.ts`

This module injects double-click export buttons and builds a ZIP payload containing text logs, a printable HTML report, and remote attachments. Double-clicking within `600` milliseconds triggers `executeExportAll()`. It defines `MAX_ZIP_FILES` as `80` and limits remote attachments to `Math.max(0, 80 - coreFilesToZip.length)` so core report files always fit.

| Function                                                   | Summary                                                                  | Inputs                  | Outputs                           | Side effects, errors, and security                                                                                                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getFilenameFromUrl(urlStr)`                               | Extracts the trailing path segment of a URL.                             | URL string              | String                            | Falls back to `'media_file'`.                                                                                                                                                                                       |
| `sanitizeFile(name, fallback)`                             | Restricts filenames to Arabic, ASCII, digits, `.`, `-`, `_`, and spaces. | Name and fallback       | String                            | Replaces disallowed characters with `_`.                                                                                                                                                                            |
| `toDisplayText()`, `escapeHtml()`, and `escapeHtmlValue()` | Escape text values for generated `report.html`.                          | Unknown value, fallback | String                            | Encodes `&`, `<`, `>`, `"`, and `'` as HTML entities.                                                                                                                                                               |
| `resolveMostaqlExportUrl(value)`                           | Validates an export asset URL against `mostaql.com`.                     | URL string or `null`    | URL string or `null`              | Uses `resolvePlatformUrl()`.                                                                                                                                                                                        |
| `isSafeLocalAssetPath(value)`                              | Rejects absolute paths, backslashes, colons, `.`, and `..`.              | Path or `null`          | Boolean                           | Guards local relative asset paths in generated HTML.                                                                                                                                                                |
| `resolveReportAssetUrl(localPath, remoteUrl)`              | Prefers a safe local ZIP path over a validated remote URL.               | Local path, remote URL  | URL string or `null`              | Returns `null` if neither value passes validation.                                                                                                                                                                  |
| `injectMessageExporter(downloads)`                         | Mounts `#mostaql-export-chat-btn` after `#message-meta`.                 | Download service        | `PlatformDisposer` or `undefined` | Requires two clicks within `600` ms. Updates labels on `onLanguageChange()`.                                                                                                                                        |
| `injectProjectExporter(downloads)`                         | Mounts `#mostaql-export-project-btn` inside the sidebar container.       | Download service        | `PlatformDisposer` or `undefined` | Requires two clicks within `600` ms. Updates labels on `onLanguageChange()`.                                                                                                                                        |
| `executeExportAll(downloads)`                              | Collects messages, project details, bids, and assets into a ZIP.         | Download service        | `Promise<void>`                   | Generates `report.html`, optional `all_attachments_links.txt`, `chat_log.txt`, `chat_log_simple.txt`, `other_bids_details.txt`, `project_details.txt`, and `my_proposal.txt`, then calls `downloads.downloadZip()`. |

Generated reports use `EXPORT_ICON_SHIM_CSS` to avoid external icon fonts and apply `dir` and `lang` from `getDirection()` and `getLanguage()`.

### `src/platforms/mostaql/content/home.ts`

This module injects the `#mostaql-msg-tools` panel into `#project-states`, disables links listed in `MOSTAQL_SELECTORS.home.disabledBidLinks`, removes progress bars matching `MOSTAQL_SELECTORS.home.hiddenProgressLabels`, and mounts the analytics and monitored-projects modals. It subscribes to `onLanguageChange()` to re-render labels and reset cached stats.

| Function                                                              | Summary                                                      | Inputs               | Outputs                           | Side effects                                                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `resolveMostaqlUrl(value)` and `resolveMostaqlProjectUrl(value)`      | Normalize general and project URLs on `mostaql.com`.         | URL string or `null` | URL string or `null`              | Uses `resolvePlatformUrl()`.                                                                                 |
| `injectDashboardStats(tracking)`                                      | Mounts the tools panel and both modals on the homepage.      | Tracking service     | `PlatformDisposer` or `undefined` | Removes injected elements and stops countdown timers on dispose.                                             |
| `injectMonitoredProjects(tracking)`                                   | Ensures `#rasid-monitored-modal` is present.                 | Tracking service     | `PlatformDisposer` or `undefined` | Returns `undefined` when the modal already existed.                                                          |
| `_injectAnalyticsModal()` and `_openAnalyticsModal()`                 | Build and open `#rasid-analytics-modal`.                     | None                 | Void                              | Triggers `_loadBidStats()` once until reset on error or language change.                                     |
| `_injectMonitoredModal(tracking)` and `_openMonitoredModal(tracking)` | Build and open `#rasid-monitored-modal`.                     | Tracking service     | Void                              | Loads tracked projects sorted by descending `lastChecked`.                                                   |
| `_loadBidStats()` and `_renderBidStats(stats)`                        | Fetch and render overall, 30-day, 24-hour, and countdown UI. | Status stats         | `Promise<void>` or void           | Renders up to 3 countdown columns for recent 24-hour bids with remaining time greater than `0`.              |
| `_startSlotCountdowns()` and `_stopSlotCountdowns()`                  | Manage the 1-second `window.rasidCountdownsInterval` timer.  | None                 | Void                              | Updates remaining `HH:MM:SS` text and progress bar colors based on elapsed percentage (`25%`, `50%`, `85%`). |

### `src/platforms/mostaql/content/prompts.ts`

This module provides prompt list, save, and modal editor helpers for the Mostaql project sidebar.

| Function                                                | Summary                                            | Inputs                              | Outputs | Side effects                                                                   |
| ------------------------------------------------------- | -------------------------------------------------- | ----------------------------------- | ------- | ------------------------------------------------------------------------------ |
| `loadPrompts(services, callback)`                       | Lists prompt templates and invokes `callback`.     | Prompt services, callback           | Void    | Skips execution when `isContextValid()` is `false`.                            |
| `savePrompt(services, promptData, callback?, onError?)` | Saves a prompt template via `services.save()`.     | Services, draft, callbacks          | Void    | Calls `onError` when context is invalid or saving fails.                       |
| `createPromptModal(services, onSave?, existingPrompt?)` | Mounts `#mostaql-prompt-modal` in `document.body`. | Services, optional callback, prompt | Void    | Displays `AI_PROMPT_VARIABLES` help text. Alerts if title or content is empty. |

### `src/platforms/mostaql/content/autofill.ts`

This module queues Mostaql autofill drafts from the quick bid button or direct AI provider mode.

| Function                                                                      | Summary                                         | Inputs            | Outputs         | Side effects                                                   |
| ----------------------------------------------------------------------------- | ----------------------------------------------- | ----------------- | --------------- | -------------------------------------------------------------- |
| `handleQuickBidClick(proposals)`                                              | Reads the quick template, budget, and duration. | Proposal services | `Promise<void>` | Skips execution if context is invalid or `projectId` is empty. |
| `queueProposalAutofill({ proposals, projectId, proposal, amount, duration })` | Persists a `mostaql` autofill draft.            | Draft fields      | `Promise<void>` | Defaults `amount` and `duration` to `0`.                       |

### `src/platforms/mostaql/content/profile.ts`

This module defines `injectProfileTools()`, which appends a `#mostaql-profile-tools` container with a single Arabic placeholder button to `.profile_card` or `#profile-sidebar` and returns a disposer.

## Theme CSS variables

`entrypoints/mostaql.content/style.css` defines 20 `--rasid-*` custom properties. Light mode sits under `:root`. Dark mode sits under `[data-bs-theme='dark']`, `[data-theme='dark']`, `html.dark`, and `body.dark`. System dark mode sits under `@media (prefers-color-scheme: dark)` when neither light attribute is set.

| Variable                   | Light value                       | Dark value                       |
| -------------------------- | --------------------------------- | -------------------------------- |
| `--rasid-bg-card`          | `#ffffff`                         | `#28282a`                        |
| `--rasid-bg-modal`         | `#ffffff`                         | `#232325`                        |
| `--rasid-text-primary`     | `#171717`                         | `#ededed`                        |
| `--rasid-text-secondary`   | `#525252`                         | `#a1a1a6`                        |
| `--rasid-text-muted`       | `#737373`                         | `#85858b`                        |
| `--rasid-border`           | `rgba(0, 0, 0, 0.08)`             | `rgba(255, 255, 255, 0.08)`      |
| `--rasid-border-subtle`    | `rgba(0, 0, 0, 0.05)`             | `rgba(255, 255, 255, 0.05)`      |
| `--rasid-btn-bg`           | `#f8f9fa`                         | `#323235`                        |
| `--rasid-btn-color`        | `#262626`                         | `#ededed`                        |
| `--rasid-btn-border`       | `rgba(0, 0, 0, 0.12)`             | `rgba(255, 255, 255, 0.1)`       |
| `--rasid-btn-hover-bg`     | `#f0f2f5`                         | `#3b3b40`                        |
| `--rasid-btn-hover-border` | `rgba(0, 0, 0, 0.2)`              | `rgba(255, 255, 255, 0.18)`      |
| `--rasid-primary`          | `#2386c8`                         | `#2386c8`                        |
| `--rasid-primary-hover`    | `#1c72ac`                         | `#389de0`                        |
| `--rasid-primary-subtle`   | `rgba(35, 134, 200, 0.06)`        | `rgba(35, 134, 200, 0.1)`        |
| `--rasid-status-danger`    | `#dc2626`                         | `#e5484d`                        |
| `--rasid-status-success`   | `#16a34a`                         | `#4cc38a`                        |
| `--rasid-progress-bg`      | `#edf0f3`                         | `#38383c`                        |
| `--rasid-card-shadow`      | `0 1px 3px rgba(0, 0, 0, 0.05)`   | `0 2px 8px rgba(0, 0, 0, 0.3)`   |
| `--rasid-modal-shadow`     | `0 16px 40px rgba(0, 0, 0, 0.15)` | `0 20px 48px rgba(0, 0, 0, 0.6)` |

In `src/platforms/mostaql/content/home.ts`, the bid-stats error box references `var(--rasid-danger, #dc3545)` instead of `--rasid-status-danger`, so it always uses the `#dc3545` fallback.

## Related documentation

- [Content scripts and platforms](../../09-content-scripts-and-platforms.md)
- [Adding a platform](../../18-adding-a-platform.md)
- [Shared DOM, internationalization, network, parsing, and config source reference](shared-dom-network-utils.md)
