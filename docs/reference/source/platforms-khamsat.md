# Khamsat platform source reference

This reference describes `src/platforms/khamsat` at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22. These modules run in background monitoring and in the Khamsat content script.

## `src/platforms/khamsat/index.ts`

This module re-exports the public Khamsat symbols. It defines no functions. The module exports these symbols:

- `khamsatAdapter`
- `createKhamsatMonitoringAdapter`
- `parseKhamsatListingHtml`
- `parseKhamsatProjectHtml`

## `src/platforms/khamsat/feeds.ts`

This module defines the Khamsat community request feed URL. It defines no functions.

- `KHAMSAT_FEEDS.requests` is `'https://khamsat.com/community/requests'`.

## `src/platforms/khamsat/monitoring.ts`

This module builds the background monitoring adapter for Khamsat.

| Function                                     | Summary                                 | Inputs                         | Outputs                     | Side effects                                                                                                                                          |
| -------------------------------------------- | --------------------------------------- | ------------------------------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createKhamsatMonitoringAdapter(htmlParser)` | Creates the Khamsat monitoring adapter. | `PlatformMonitoringHtmlParser` | `PlatformMonitoringAdapter` | Sets `debugProbeUrl` to `KHAMSAT_FEEDS.requests` and `hydrationDelayMs` to `2000`. Returns the requests feed only when Khamsat monitoring is enabled. |

## `src/platforms/khamsat/html-parser.ts`

This module parses fetched Khamsat listing HTML and request detail HTML.

| Function                             | Summary                                                     | Inputs                         | Outputs                       | Side effects, errors, and security                                                                                                                                  |
| ------------------------------------ | ----------------------------------------------------------- | ------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parseDocument(html)`                | Creates a sanitized DOM `Document`.                         | HTML string                    | `Document`                    | Calls `parseSafeDocument()` from `src/shared/dom/safe-html.ts`.                                                                                                     |
| `normalizeText(value)`               | Collapses repeated whitespace and trims text.               | String, `null`, or `undefined` | String                        | Pure helper.                                                                                                                                                        |
| `resolveKhamsatRequestUrl(href)`     | Normalizes a Khamsat request URL.                           | `href` or `null`               | URL string or `null`          | Requires `https://khamsat.com` and a `/community/requests/<id>` path.                                                                                               |
| `resolveKhamsatUrl(href)`            | Normalizes a general Khamsat URL.                           | `href` or `null`               | URL string or `null`          | Requires `https://khamsat.com`.                                                                                                                                     |
| `extractKhamsatRequestId(url)`       | Extracts the numeric request ID from a normalized URL.      | URL string                     | ID string or `null`           | Matches `/community/requests/(\d+)`.                                                                                                                                |
| `findKhamsatSidebarPublishDate(doc)` | Finds the publish date inside the request detail sidebar.   | `Document`                     | String                        | Skips `a` elements inside `.sidebar_user`. Matches rows containing `تاريخ النشر`, `نشر في`, or `تاريخ الإضافة`. Prefers `title`, then `datetime`, then text.        |
| `parseKhamsatListingHtml(html)`      | Parses `tr.forum_post` listing rows into `JobRecord` items. | HTML string                    | `JobRecord[]`                 | Deduplicates by ID. Distinguishes publish time from last interaction when one or two `span[title]` nodes exist. Stores `time`, `postedAt`, and `lastInteractionAt`. |
| `parseKhamsatProjectHtml(html)`      | Parses a request detail page into partial job fields.       | HTML string                    | Partial `JobRecord` or `null` | Extracts `description`, preferring candidates of at least 80 characters, `clientName`, `postedAt`, and `attachments`. Returns `null` if all four are empty.         |

## `src/platforms/khamsat/adapter.ts`

This module exports `khamsatAdapter`, the `PlatformAdapter` implementation for Khamsat. It defines these constants:

- `KHAMSAT_MATCHES` is `['https://khamsat.com/*']`.
- `KHAMSAT_AUTOFILLED_CLASS` is `'rasid-autofilled'`.

| Function                       | Summary                                               | Inputs                          | Outputs               | Side effects, errors, and security                                                                                                                                |
| ------------------------------ | ----------------------------------------------------- | ------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isContextValid()`             | Checks that extension runtime and storage exist.      | None                            | Boolean               | Catches invalidated-context access errors.                                                                                                                        |
| `matchPage(url)`               | Classifies a Khamsat URL as `'project'` or `'other'`. | `URL`                           | `PlatformPage`        | Uses `extractKhamsatProjectId(url.pathname)`.                                                                                                                     |
| `applyProposalAutofill(input)` | Writes a queued draft into the reply textarea.        | Project page, `Document`, draft | `AutofillApplyResult` | Rejects mismatched `projectId`. Returns `'retry'` when the textarea is absent. Calls `setFormControlValue()` with keyboard events and scrolls the form into view. |

The adapter registers one UI contribution with ID `khamsat.project-panel` for `'project'` pages. It also implements `getObservationTargets()` using `KHAMSAT_SELECTORS.observation.targets`.

## `src/platforms/khamsat/selectors.ts`

This module holds the Khamsat CSS selector registry and DOM query helpers. It exports `KHAMSAT_SELECTORS` with `listing`, `project`, `autofill`, `panel`, and `observation` groups.

| Function                            | Summary                                                  | Inputs                      | Outputs           | Side effects                                  |
| ----------------------------------- | -------------------------------------------------------- | --------------------------- | ----------------- | --------------------------------------------- |
| `extractKhamsatProjectId(pathname)` | Extracts the numeric request ID from a pathname.         | Pathname string             | String            | Returns an empty string when no match exists. |
| `queryFirst(root, selectors)`       | Returns the first matching element from a selector list. | `ParentNode`, selector list | Element or `null` | Pure DOM query helper.                        |
| `queryAll(root, selectors)`         | Returns deduplicated elements across a selector list.    | `ParentNode`, selector list | Element array     | Uses a `Set` to preserve unique elements.     |

## `src/platforms/khamsat/content/data.ts`

This module extracts current request data from a live Khamsat page for tracking and AI proposal prompts. It ignores common breadcrumb labels listed in `BREADCRUMB_IGNORED_LABELS` and accepts only attachments matching `ATTACHMENT_FILE_PATTERN`.

| Function                              | Summary                                               | Inputs                          | Outputs                            | Side effects, errors, and security                                                                                        |
| ------------------------------------- | ----------------------------------------------------- | ------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `normalizeText(value)`                | Collapses whitespace and trims text.                  | String, `null`, or `undefined`  | String                             | Pure helper.                                                                                                              |
| `resolveKhamsatUrl(href, baseUrl)`    | Normalizes a link against the Khamsat host allowlist. | `href` or `null`, `URL`         | URL string or `null`               | Requires `https://khamsat.com`.                                                                                           |
| `getTitle(doc)`                       | Extracts the request title.                           | `Document`                      | String                             | Checks title candidate selectors, then strips the Khamsat suffix from `doc.title`.                                        |
| `getDescription(doc)`                 | Extracts the request description.                     | `Document`                      | String                             | Prefers the first matching element with at least 80 characters.                                                           |
| `getCategory(doc)`                    | Extracts the category from breadcrumbs.               | `Document`                      | String or `undefined`              | Returns the last breadcrumb label outside `BREADCRUMB_IGNORED_LABELS`.                                                    |
| `getClientName(doc)`                  | Extracts the requester name.                          | `Document`                      | String or `undefined`              | Checks sidebar owner links before generic author selectors.                                                               |
| `getPublishDate(doc)`                 | Extracts the publish date.                            | `Document`                      | String or `undefined`              | Prefers `HTMLTimeElement.dateTime` over text content.                                                                     |
| `getAttachments(doc, url)`            | Extracts deduplicated file attachment links.          | `Document`, base `URL`          | Attachment array or `undefined`    | Requires an allowed Khamsat URL, a non-empty name, and a matching file extension.                                         |
| `extractKhamsatProposalSource(input)` | Builds the tracked project record and AI context.     | Project page, `Document`, `URL` | `PlatformProposalSource` or `null` | Returns `null` when `projectId`, `title`, or `description` is missing. Sets `minBudget` to `5` and `durationDays` to `0`. |

## `src/platforms/khamsat/content/project-panel.ts`

This module injects the localized `#rasid-khamsat-panel` aside element into Khamsat request pages.

| Function                          | Summary                                         | Inputs                     | Outputs            | Side effects                                                                                                                                                      |
| --------------------------------- | ----------------------------------------------- | -------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getCurrentUrl(doc)`              | Reads the current document location as a `URL`. | `Document`                 | `URL`              | Falls back to `globalThis.location.href` if `doc.defaultView` is absent.                                                                                          |
| `createPanelRoot(doc)`            | Replaces any existing panel root element.       | `Document`                 | `HTMLElement`      | Removes `#rasid-khamsat-panel` if present and creates a new `<aside>`.                                                                                            |
| `mountKhamsatProjectPanel(input)` | Mounts tracking and proposal controls.          | Page, `Document`, services | `PlatformDisposer` | Sets `dir` and `lang`, loads prompts and tracking state, handles bridge or autofill output, subscribes to `onLanguageChange()`, and removes the panel on dispose. |

## Related documentation

- [Content scripts and platforms](../../09-content-scripts-and-platforms.md)
- [Adding a platform](../../18-adding-a-platform.md)
- [Shared DOM, internationalization, network, parsing, and config source reference](shared-dom-network-utils.md)
