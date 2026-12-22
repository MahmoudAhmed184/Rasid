# Nafezly platform source reference

This reference describes `src/platforms/nafezly` at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22. These modules run in background monitoring and in the Nafezly content script.

## `src/platforms/nafezly/index.ts`

This module re-exports the public Nafezly symbols. It defines no functions. The module exports these symbols:

- `nafezlyAdapter`
- `createNafezlyMonitoringAdapter`
- `parseNafezlyListingHtml`
- `parseNafezlyProjectHtml`

## `src/platforms/nafezly/feeds.ts`

This module defines the Nafezly projects feed URL. It defines no functions.

- `NAFEZLY_FEEDS.projects` is `'https://nafezly.com/projects'`.

## `src/platforms/nafezly/monitoring.ts`

This module builds the background monitoring adapter for Nafezly.

| Function                                     | Summary                                 | Inputs                         | Outputs                     | Side effects                                                                                                                                          |
| -------------------------------------------- | --------------------------------------- | ------------------------------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createNafezlyMonitoringAdapter(htmlParser)` | Creates the Nafezly monitoring adapter. | `PlatformMonitoringHtmlParser` | `PlatformMonitoringAdapter` | Sets `debugProbeUrl` to `NAFEZLY_FEEDS.projects` and `hydrationDelayMs` to `1000`. Returns the projects feed only when Nafezly monitoring is enabled. |

## `src/platforms/nafezly/html-parser.ts`

This module parses fetched Nafezly listing HTML and project detail HTML.

| Function                               | Summary                                                      | Inputs                         | Outputs                       | Side effects, errors, and security                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------ | ------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `parseDocument(html)`                  | Creates a sanitized DOM `Document`.                          | HTML string                    | `Document`                    | Calls `parseSafeDocument()` from `src/shared/dom/safe-html.ts`.                                                                                                          |
| `normalizeText(value)`                 | Collapses whitespace and trims text.                         | String, `null`, or `undefined` | String                        | Pure helper.                                                                                                                                                             |
| `resolveNafezlyProjectUrl(href)`       | Normalizes a Nafezly project URL.                            | `href` or `null`               | URL string or `null`          | Requires `https://nafezly.com` and a `/project/<id>` path.                                                                                                               |
| `extractNafezlyProjectId(url)`         | Extracts the numeric project ID from a normalized URL.       | URL string                     | ID string or `null`           | Matches `/project/(\d+)`.                                                                                                                                                |
| `findSectionContent(doc, headingText)` | Finds a `.main-nafez-box-styles` block by `.mb-1` heading.   | `Document`, heading string     | `HTMLElement` or `null`       | Pure DOM query helper.                                                                                                                                                   |
| `parseDetailRows(section)`             | Converts `.col-12.row` child columns into a label-value map. | `ParentNode`                   | String record                 | Reads only the first two direct child `div` columns per row.                                                                                                             |
| `parseNafezlyListingHtml(html)`        | Parses `.project-box` cards into `JobRecord` items.          | HTML string                    | `JobRecord[]`                 | Deduplicates by ID. Extracts `description`, `poster`, `budget`, `duration`, `bidsText`, `time`, and ISO `postedAt` via `parseJobPostedAt()`. Sets `status` to `'مفتوح'`. |
| `parseNafezlyProjectHtml(html)`        | Parses project detail sections and skill tags.               | HTML string                    | Partial `JobRecord` or `null` | Extracts `description`, `status`, `postedAt`, `duration`, `budget`, `bidsText`, `clientName`, and `tags`. Returns `null` when all fields are empty.                      |

## `src/platforms/nafezly/adapter.ts`

This module exports `nafezlyAdapter`, the `PlatformAdapter` implementation for Nafezly. It defines `NAFEZLY_MATCHES` as `['https://nafezly.com/*']`.

| Function           | Summary                                               | Inputs | Outputs        | Side effects, errors, and security            |
| ------------------ | ----------------------------------------------------- | ------ | -------------- | --------------------------------------------- |
| `isContextValid()` | Checks that extension runtime and storage exist.      | None   | Boolean        | Catches invalidated-context access errors.    |
| `matchPage(url)`   | Classifies a Nafezly URL as `'project'` or `'other'`. | `URL`  | `PlatformPage` | Uses `extractNafezlyProjectId(url.pathname)`. |

The adapter delegates `extractProposalSource()` to `extractNafezlyProposalSource()` and `applyProposalAutofill()` to `applyNafezlyProposalAutofill()`. It registers one UI contribution with ID `nafezly.project-panel` for `'project'` pages, which returns `'deferred'` until `#add-offer` exists. It also implements `getObservationTargets()` using `NAFEZLY_SELECTORS.observation.targets`.

## `src/platforms/nafezly/selectors.ts`

This module holds the Nafezly CSS selector registry and DOM query helpers. It exports `NAFEZLY_SELECTORS` with `project`, `autofill`, `panel`, and `observation` groups.

| Function                            | Summary                                                  | Inputs                              | Outputs           | Side effects                                  |
| ----------------------------------- | -------------------------------------------------------- | ----------------------------------- | ----------------- | --------------------------------------------- |
| `extractNafezlyProjectId(pathname)` | Extracts the numeric project ID from a pathname.         | Pathname string                     | String            | Returns an empty string when no match exists. |
| `queryFirst(root, selectors)`       | Returns the first matching element from a selector list. | `ParentNode`, selector list         | Element or `null` | Pure DOM query helper.                        |
| `queryAll(root, selectors)`         | Returns deduplicated elements for one or more selectors. | `ParentNode`, string or string list | Element array     | Uses a `Set` to preserve unique elements.     |

## `src/platforms/nafezly/content/data.ts`

This module extracts live project data from Nafezly project pages for tracking and AI proposal prompts.

| Function                              | Summary                                            | Inputs                          | Outputs                            | Side effects                                                                                                                                                     |
| ------------------------------------- | -------------------------------------------------- | ------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `normalizeText(value)`                | Collapses whitespace and trims text.               | String, `null`, or `undefined`  | String                             | Pure helper.                                                                                                                                                     |
| `findSection(doc, headingText)`       | Finds a `.main-nafez-box-styles` block by heading. | `Document`, heading string      | `HTMLElement` or `null`            | Pure DOM query helper.                                                                                                                                           |
| `parseDetailRows(section)`            | Converts `.col-12.row` columns into a record.      | `ParentNode`                    | String record                      | Reads the first two direct child `div` columns per row.                                                                                                          |
| `getTitle(doc)`                       | Extracts the project title.                        | `Document`                      | String                             | Checks `meta[name="nafezly-title"]`, then `doc.title` without the Nafezly suffix, then `h1`.                                                                     |
| `getDescription(doc)`                 | Extracts the project description.                  | `Document`                      | String                             | Reads `h2.naskh, h2` inside the `تفاصيل المشروع` section.                                                                                                        |
| `extractNafezlyProposalSource(input)` | Builds the tracked project record and AI context.  | Project page, `Document`, `URL` | `PlatformProposalSource` or `null` | Returns `null` if `title`, `description`, or `projectId` is missing. Computes `minBudget` via `parseBudgetFloor()` and `durationDays` via `parseDurationDays()`. |

## `src/platforms/nafezly/content/autofill.ts`

This module applies queued proposal drafts on authenticated Nafezly project pages. It defines `NAFEZLY_AUTOFILLED_CLASS` as `'rasid-nafezly-autofilled'`.

| Function                              | Summary                                              | Inputs                          | Outputs               | Side effects, errors, and security                                                                                                                                                                                                   |
| ------------------------------------- | ---------------------------------------------------- | ------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `getAuthState(doc)`                   | Reads `meta[name="is_auth"]` to check login state.   | `Document`                      | Boolean               | Returns `true` only when `content` equals `'1'`.                                                                                                                                                                                     |
| `applyNafezlyProposalAutofill(input)` | Writes proposal, amount, and duration form controls. | Project page, `Document`, draft | `AutofillApplyResult` | Rejects mismatched `projectId` and logged-out pages. Returns `'retry'` if the textarea is absent. Avoids reusing `durationInput` as `amountInput`. Uses `setFormControlValue()` with keyboard events and scrolls the form into view. |

## `src/platforms/nafezly/content/project-panel.ts`

This module injects the localized `#rasid-nafezly-panel` aside element into Nafezly project pages.

| Function                          | Summary                                         | Inputs                     | Outputs            | Side effects                                                                                                                                                      |
| --------------------------------- | ----------------------------------------------- | -------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getCurrentUrl(doc)`              | Reads the current document location as a `URL`. | `Document`                 | `URL`              | Falls back to `globalThis.location.href` if `doc.defaultView` is absent.                                                                                          |
| `createPanelRoot(doc)`            | Replaces any existing panel root element.       | `Document`                 | `HTMLElement`      | Removes `#rasid-nafezly-panel` if present and creates a new `<aside>`.                                                                                            |
| `mountNafezlyProjectPanel(input)` | Mounts tracking and proposal controls.          | Page, `Document`, services | `PlatformDisposer` | Sets `dir` and `lang`, loads prompts and tracking state, handles bridge or autofill output, subscribes to `onLanguageChange()`, and removes the panel on dispose. |

## Related documentation

- [Content scripts and platforms](../../09-content-scripts-and-platforms.md)
- [Adding a platform](../../18-adding-a-platform.md)
- [Shared DOM, internationalization, network, parsing, and config source reference](shared-dom-network-utils.md)
