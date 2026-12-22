# Shared DOM, internationalization, network, parsing, and config source reference

This reference describes `src/shared/dom`, `src/shared/i18n`, `src/shared/network`, `src/shared/parsing`, `src/platforms` shared files, root configuration files, and static assets at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22.

## DOM utilities

### `src/shared/dom/safe-html.ts`

This module sanitizes untrusted HTML strings before calling `DOMParser`. It defines these constants:

- `SCRIPT_PATTERN` and `UNCLOSED_OR_EMPTY_SCRIPT_PATTERN` match complete and unclosed `<script>` blocks.
- `COMMENT_PATTERN` matches HTML comments.
- `DANGEROUS_URL_PROTOCOL_PATTERN` matches `javascript:`, `vbscript:`, and `data:text/html` schemes.
- `EVENT_HANDLER_NAME_PATTERN` matches attribute names starting with `on` followed by an ASCII letter.
- `POTENTIAL_THREAT_PATTERN` fast-paths tags that contain no candidate handler, scheme, or entity sequences.

| Function                           | Summary                                                    | Inputs      | Outputs    | Side effects, errors, and security                                                                                          |
| ---------------------------------- | ---------------------------------------------------------- | ----------- | ---------- | --------------------------------------------------------------------------------------------------------------------------- |
| `decodeHtmlEntities(value)`        | Decodes hex, decimal, `:`, tab, newline, and `&` entities. | String      | String     | Guards `String.fromCodePoint()` with `codePoint <= 0x10ffff`.                                                               |
| `isDangerousUrlValue(value)`       | Detects dangerous URL schemes after decoding.              | String      | Boolean    | Decodes entities, strips ASCII control characters and spaces (`\u0000-\u0020`), and tests `DANGEROUS_URL_PROTOCOL_PATTERN`. |
| `sanitizeAttributes(attrs)`        | Removes event handlers and dangerous attribute values.     | String      | String     | Parses quoted and unquoted attributes and escapes `"` inside unquoted values.                                               |
| `stripScriptTagsIteratively(html)` | Removes nested `<script>` blocks in up to 10 passes.       | HTML string | String     | Stops early when a pass produces no change.                                                                                 |
| `findTagEnd(html, startIndex)`     | Finds the closing `>` outside quoted attribute values.     | HTML, index | Number     | Returns `-1` for unclosed tags.                                                                                             |
| `sanitizeHtmlForParsing(html)`     | Strips scripts, comments, event handlers, and bad URLs.    | HTML string | String     | Strips scripts before and after comment removal so `<!--` inside a script literal cannot hide later markup.                 |
| `parseSafeDocument(html)`          | Parses sanitized HTML into a `Document`.                   | HTML string | `Document` | Calls `new DOMParser().parseFromString(sanitizeHtmlForParsing(html), 'text/html')`.                                         |

### `src/shared/dom/form-events.ts`

This module writes values to `HTMLInputElement`, `HTMLTextAreaElement`, and `HTMLSelectElement` controls through prototype setters so page frameworks detect updates.

| Function                                        | Summary                                                         | Inputs                   | Outputs                   | Side effects                                                                                                                                                             |
| ----------------------------------------------- | --------------------------------------------------------------- | ------------------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `getValueDescriptor(control)`                   | Looks up the native `value` property descriptor.                | Form control             | Descriptor or `undefined` | Checks textarea, select, and input prototypes.                                                                                                                           |
| `dispatchFormValueEvents(control, options)`     | Dispatches focus, input, change, optional key, and blur events. | Control and options      | Void                      | Dispatches `keydown`, `keyup`, and `keypress` when `includeKeyboardEvents` is `true`. Dispatches `blur` after `blurDelayMs` (`50` ms default, or disabled with `false`). |
| `setFormControlValue(control, value, options?)` | Sets the control value, optional class, and events.             | Control, string, options | Void                      | Calls the native setter when present and adds `highlightClassName` if provided.                                                                                          |

### `src/shared/dom/html-fragments.ts`

This module parses small HTML fragments safely via `parseSafeDocument()`.

| Function                                      | Summary                                              | Inputs                  | Outputs           | Side effects                                 |
| --------------------------------------------- | ---------------------------------------------------- | ----------------------- | ----------------- | -------------------------------------------- |
| `wrapHtmlFragment(html, context)`             | Wraps table rows inside `<table><tbody>` or `<div>`. | HTML and context        | String            | Supports `'default'` and `'table-body'`.     |
| `queryHtmlFragment(html, selector, options?)` | Parses a fragment and returns the first match.       | HTML, selector, options | Element or `null` | Returns `null` when trimmed `html` is empty. |

### `src/shared/dom/icon-shim.css`

This stylesheet provides CSS icon shims for dashboard and content UI. It defines no functions.

## Internationalization

No separate source reference file exists for `src/shared/i18n`, so all four files are documented here.

### `src/shared/i18n/types.ts`

This module exports `AppLanguage` as `'ar' | 'en'` and `TranslationParams` as `Record<string, string | number>`. It defines no functions.

### `src/shared/i18n/ar.ts` and `src/shared/i18n/en.ts`

These two modules hold the Arabic and English translation dictionaries. Both files contain 340 keys. `en.ts` is typed as `Record<TranslationKey, string>` against `TranslationKey` exported by `ar.ts`. The unit test in `tests/src/shared/i18n/i18n.test.ts` asserts that both dictionaries have identical sorted key sets.

### `src/shared/i18n/index.ts`

This module manages active language state, listener notifications, dictionary lookup, parameter interpolation, date formatting, and storage synchronization.

| Function                                               | Summary                                                    | Inputs                        | Outputs                | Side effects, errors, and security                                                                                                                                                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------- | ----------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getLanguage()`                                        | Returns the current `activeLanguage` (`'ar'` by default).  | None                          | `AppLanguage`          | Pure getter.                                                                                                                                                                                                                                        |
| `onLanguageChange(listener)`                           | Registers a listener notified when the language changes.   | Callback `(lang) => void`     | Unsubscribe            | Returns a function that deletes the listener from `languageChangeListeners`.                                                                                                                                                                        |
| `setLanguage(lang)`                                    | Sets `'ar'` or `'en'` and notifies listeners on change.    | `AppLanguage`                 | Void                   | Ignores unsupported values. Swallows listener exceptions.                                                                                                                                                                                           |
| `detectBrowserLanguage()`                              | Checks `navigator.language` for an `'en'` prefix.          | None                          | `AppLanguage`          | Returns `'en'` for English locales and `'ar'` otherwise.                                                                                                                                                                                            |
| `getDirection(lang?)`                                  | Returns `'ltr'` for `'en'` and `'rtl'` for `'ar'`.         | Optional `AppLanguage`        | `'rtl' \| 'ltr'`       | Defaults to `activeLanguage`.                                                                                                                                                                                                                       |
| `getLocale(lang?)`                                     | Returns `'en-US'` for `'en'` and `'ar-EG'` for `'ar'`.     | Optional `AppLanguage`        | String                 | Defaults to `activeLanguage`.                                                                                                                                                                                                                       |
| `t(key, params?)`                                      | Looks up a translation and interpolates `{param}` tokens.  | Key and optional `params`     | String                 | Uses `Object.hasOwn()` on the active dictionary, Arabic fallback, and `params` to block prototype properties. Uses a replacer callback so `$` sequences like `$&` or `$$` in values remain literal. Returns `key` if absent from both dictionaries. |
| `parseDateInput(input)`                                | Converts `Date`, string, or number into a valid `Date`.    | Date input                    | `Date` or `null`       | Returns `null` for invalid timestamps.                                                                                                                                                                                                              |
| `formatDate()`, `formatTime()`, and `formatDateTime()` | Format dates with `Intl.DateTimeFormat`.                   | Date input, options, language | String                 | Returns `''` for invalid dates. `formatTime()` defaults to 2-digit hour and minute. `formatDateTime()` defaults to medium date and short time.                                                                                                      |
| `initStorageLanguage()`                                | Initializes language from local storage or browser locale. | None                          | `Promise<AppLanguage>` | Reads `language` then `settings.language`. Falls back to `detectBrowserLanguage()`.                                                                                                                                                                 |

At module load time, `src/shared/i18n/index.ts` registers a `browser.storage.onChanged` listener on the `'local'` area when available so live language updates propagate across extension contexts.

## Network utilities

### `src/shared/network/challenge-page.ts`

This module detects anti-bot challenge pages before marketplace HTML parsing. It defines these constant lists:

- `TITLE_SCOPED_MARKERS` contains `'just a moment'` and `'attention required'`.
- `STRUCTURAL_CHALLENGE_MARKERS` contains 12 markers covering Cloudflare, Turnstile, AWS WAF, CAPTCHA prompts, and DDoS-Guard.
- `MARKETPLACE_CONTENT_HINTS` contains `'project-row'`, `'forum_post'`, `'project-box'`, `'project-post__body'`, `'main-nafez-box-styles'`, and `'community/requests'`.

| Function                       | Summary                                              | Inputs      | Outputs                        | Side effects, errors, and security                                                                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------- | ----------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hasMarketplaceContent(html)`  | Checks whether lowercase HTML has real listing cues. | String      | Boolean                        | Internal helper.                                                                                                                                                                                                            |
| `detectChallengePage(html)`    | Returns the first matching challenge marker.         | HTML string | `ChallengePageMatch` or `null` | Checks `<title>` against `TITLE_SCOPED_MARKERS` first. Returns `null` when `MARKETPLACE_CONTENT_HINTS` match so body mentions of Turnstile in job posts do not trigger false positives. Checks remaining markers otherwise. |
| `looksLikeChallengePage(html)` | Boolean wrapper around `detectChallengePage()`.      | HTML string | Boolean                        | Pure helper.                                                                                                                                                                                                                |

### `src/shared/network/delay.ts`

This module exports `delay(ms, signal?)`, which resolves after `ms` milliseconds or immediately when `signal` aborts. It clears the timer on abort and removes the abort listener on normal completion.

## Parsing utilities

### `src/shared/parsing/arabic-date.ts`

This module parses Khamsat GMT timestamps, UTC ISO-like timestamps, compound Arabic relative durations, and Arabic calendar dates. It normalizes Arabic-Indic digits `٠-٩` and Extended Arabic-Indic digits `۰-۹` before parsing.

| Function                                  | Summary                                                                | Inputs                         | Outputs          | Side effects, errors, and security                                                                                                                                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------- | ------------------------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `normalizeNumerals(text)`                 | Converts Arabic-Indic and Persian digits to ASCII digits.              | String                         | String           | Internal helper shared in this file.                                                                                                                                                                               |
| `parseKhamsatGmtDate(value)`              | Parses `DD/MM/YYYY [HH:mm[:ss]] GMT` as UTC.                           | String                         | `Date` or `null` | Rejects calendar overflow such as day `32` or month `13`.                                                                                                                                                          |
| `parseRelativeDurationMs(text)`           | Parses compound Arabic relative times into milliseconds.               | String                         | Number or `null` | Strips leading `منذ`, `قبل`, `آخر تفاعل`, and approximation words. Handles standalone phrases like `نصف ساعة`, dual forms, units from seconds to years, and trailing fractions (`نصف`, `ربع`, `ثلث`) split on `و`. |
| `createValidatedLocalDate(y, m, d)`       | Constructs a local `Date` and rejects calendar rollover.               | Year, month index, day         | `Date` or `null` | Limits years to `1000` through `9999`.                                                                                                                                                                             |
| `parseArabicDate(value)`                  | Parses single-word and two-word Arabic, Levantine, and Maghrebi dates. | String, `null`, or `undefined` | `Date` or `null` | Uses `ARABIC_MONTHS` and `createValidatedLocalDate()`.                                                                                                                                                             |
| `parseJobPostedAt(value, now?)`           | Parses job timestamps in priority order.                               | Value and optional `now`       | `Date` or `null` | Checks Khamsat GMT, then `YYYY-MM-DD HH:mm(:ss)` as UTC, then `Date.parse()` guarded against bare integers, then `parseRelativeDurationMs()`, then `parseArabicDate()`.                                            |
| `calculateArabicDateAgeDays(value, now?)` | Computes absolute age in rounded-up days.                              | Value and optional `now`       | Number           | Tries `parseArabicDate()` before `parseJobPostedAt()`. Returns `-1` when unparseable.                                                                                                                              |

### `src/shared/parsing/duration.ts`

This module parses Arabic and English duration text into whole days. It normalizes Arabic-Indic and Extended Arabic-Indic digits and splits compound text on Arabic `و` between tokens.

| Function                            | Summary                                          | Inputs                         | Outputs | Side effects                                                                                                                                                               |
| ----------------------------------- | ------------------------------------------------ | ------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parseDurationSegmentDays(segment)` | Matches one unit segment into days.              | String                         | Object  | Uses word-boundary patterns so words like `عامة` do not match `عام`. Converts year to `365`, month to `30`, week to `7`, day to `1`, dual forms, and sub-day words to `0`. |
| `parseDurationDays(durationText)`   | Sums compound duration segments into total days. | String, `null`, or `undefined` | Number  | Returns `0` for sub-day-only or blank inputs. Falls back to the first integer only when no unit word matches.                                                              |

### `src/shared/parsing/numbers.ts`

This module parses budget ranges and hiring rates from Arabic and English text.

| Function                         | Summary                                              | Inputs                         | Outputs    | Side effects                                                                                               |
| -------------------------------- | ---------------------------------------------------- | ------------------------------ | ---------- | ---------------------------------------------------------------------------------------------------------- |
| `extractNumericValues(value)`    | Extracts finite numbers after numeral normalization. | String, `null`, or `undefined` | `number[]` | Replaces Arabic decimal separator `\u066B` with `.` and removes `,`, `\u066C`, and digit-bounded `\u060C`. |
| `parseBudgetFloor(budgetText)`   | Returns the minimum extracted numeric value.         | String, `null`, or `undefined` | Number     | Returns `0` when no numeric value exists.                                                                  |
| `parseBudgetCeiling(budgetText)` | Returns the maximum extracted numeric value.         | String, `null`, or `undefined` | Number     | Returns `0` when no numeric value exists.                                                                  |
| `parseHiringRate(rateText)`      | Returns the first extracted hiring rate percentage.  | String, `null`, or `undefined` | Number     | Returns `0` when `rateText` is empty or contains `'بعد'`.                                                  |

## Shared platform registry and contracts

### `src/platforms/contracts.ts`

This module defines the shared TypeScript contracts across platforms. It defines no functions. The module exports `PlatformPageKind`, `PlatformPage`, `TrackedProjectRecord`, `PlatformProposalSource`, `PlatformPromptDraft`, `AutofillApplyResult`, `ProposalGenerationResult`, `PlatformContentServices`, `PlatformDisposer`, `PlatformContributionMountResult`, `PlatformUiContribution`, `PlatformMonitoringAdapter`, and `PlatformAdapter`. It also re-exports `PlatformAutofillDraft` and `PlatformId`.

### `src/platforms/monitoring-html-parser.ts`

This module strips bulky markup before offscreen RPC transfer and routes parsing tasks through `OffscreenManager`.

| Function                                        | Summary                                                                                | Inputs             | Outputs                        | Side effects                                                                                                                                                 |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pruneHtmlForParsing(html)`                     | Removes scripts, comments, styles, SVG, noscript, iframe, media, link, and image tags. | HTML string        | String                         | Runs script removal both before and after comment removal to prevent comment-masked scripts. Reduces IPC payload size.                                       |
| `createPlatformMonitoringHtmlParser(offscreen)` | Registers local parser handlers and returns a parser facade.                           | `OffscreenManager` | `PlatformMonitoringHtmlParser` | Skips empty HTML and challenge pages before transfer. Sends pruned HTML via `requestMonitoringListingHtmlParse()` and `requestMonitoringProjectHtmlParse()`. |

### `src/platforms/platform-ids.ts`

This module re-exports platform ID helpers and constants from `src/entities/platform/model.ts`. It defines no functions.

### `src/platforms/registry.ts`

This module registers the shipped platform modules for `khamsat`, `nafezly`, and `mostaql`. All three declare `realtime.supportsSignalR` as `true`.

| Function                                       | Summary                                                   | Inputs                         | Outputs                                | Side effects                         |
| ---------------------------------------------- | --------------------------------------------------------- | ------------------------------ | -------------------------------------- | ------------------------------------ |
| `resolvePlatformModule(platformId)`            | Looks up a registered module or throws.                   | `PlatformId`                   | `PlatformModule`                       | Internal helper.                     |
| `getPlatformModules()`                         | Lists all registered platform modules.                    | None                           | `readonly PlatformModule[]`            | Pure lookup.                         |
| `createPlatformMonitoringAdapters(htmlParser)` | Builds monitoring adapters for every registered module.   | `PlatformMonitoringHtmlParser` | `readonly PlatformMonitoringAdapter[]` | Calls each module factory.           |
| `getPlatformMonitoringHtmlParser(platformId)`  | Returns listing and project parser functions by platform. | `PlatformId`                   | `PlatformMonitoringHtmlParserEntry`    | Throws for unregistered IDs.         |
| `hasEnabledSignalRPlatform(settings)`          | Checks whether any enabled platform supports SignalR.     | `ExtensionSettings`            | Boolean                                | Used by `resolveDesiredTransport()`. |

## Configuration and repository metadata

### `package.json`

This file sets package version `1.3.1`, `"type": "module"`, and Node engine `>=20.19.0`. The sole runtime dependency is `@microsoft/signalr` `^11.0.0`. It defines these scripts:

- Development scripts are `postinstall`, `dev:chrome`, and `dev:firefox`.
- Build and packaging scripts are `build`, `build:chrome`, `build:firefox`, `zip:chrome`, `zip:firefox`, `release:check`, `release:zip`, `release:evidence`, and `release:notes`.
- Code quality scripts are `format`, `format:check`, `lint`, `lint:fix`, `lint:ts`, `typecheck`, and `lint:firefox`.
- Test scripts are `test`, `test:typecheck`, `test:unit`, `test:integration`, `test:e2e`, `test:e2e:chrome`, `test:e2e:firefox`, and `test:coverage`.

### `global.json`

This file pins .NET SDK `10.0.404` with `rollForward` set to `latestFeature`, `allowPrerelease` set to `false`, and `test.runner` set to `Microsoft.Testing.Platform`.

### `wxt.config.ts`

This file configures WXT Manifest V3 builds, ZIP naming templates, and manifest generation.

- Required `host_permissions` cover `https://mostaql.com/*`, `https://khamsat.com/*`, `https://nafezly.com/*`, `https://rasid.runasp.net/*`, and `http://localhost/*`.
- Optional host permissions always include `https://chatgpt.com/*` and `https://chat.openai.com/*`. They include `https://api.openai.com/*`, `https://generativelanguage.googleapis.com/*`, and `https://api.anthropic.com/*` only when `WXT_ENABLE_UNSAFE_DIRECT_AI` is `'true'`.
- Chrome adds `'offscreen'` and `minimum_chrome_version: '120'`. Firefox omits `'offscreen'` and removes the `offscreen` entrypoint in the `entrypoints:found` hook. It adds optional permissions matching optional host permissions and configures `browser_specific_settings` for Gecko `140.0` and Gecko Android `142.0` with `data_collection_permissions.required: ['websiteContent']`.
- `stripSignalRInvalidPureAnnotations()` strips invalid `/*#__PURE__*/` comments from `node_modules/@microsoft/signalr/dist/esm/Utils.js`.

### `tsconfig.json` and `tsconfig.test.json`

`tsconfig.json` extends `.wxt/tsconfig.json`, sets `allowJs: true`, `checkJs: false`, and `noUncheckedIndexedAccess: false`, and covers `entrypoints/**/*`, `src/**/*`, `wxt.config.ts`, and `.wxt/wxt.d.ts`. `tsconfig.test.json` extends `tsconfig.json`, emits into `.test-dist`, and sets `allowJs: false` and `types: ['node']`. The `test:typecheck` script uses `tests/tsconfig.json` instead, with `noEmit: true` and `types: ['node', 'vitest']`.

### `eslint.config.mjs`

This flat ESLint config imports `.gitignore` and ignores `vendor`, `*.min.js`, `package-lock.json`, `.agents/**`, and `server/**`. It enforces `curly: ['error', 'all']` and enables type-checked rules for TypeScript outside `tests/**/*.ts`. In source files, it blocks `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, and `Function`. Inside `src/entities/**`, it blocks `wxt/browser`, `app`, and `features` imports.

### `.gitignore` and `.prettierignore`

`.gitignore` excludes `.wxt/`, `.output/`, `dist/`, `node_modules/`, `.test-dist/`, `coverage/`, `test-results/`, `playwright-report/`, `.agents/`, `skills-lock.json`, `screenshots/`, and editor files. `.prettierignore` excludes build outputs, `server/**/bin/`, `server/**/obj/`, `public/vendor/`, `package-lock.json`, `**/packages.lock.json`, and `*.min.js`.

### Backend build and workflow files

- `server/Directory.Build.props` sets `LangVersion` and `AnalysisLevel` to `latest`, enables .NET analyzers, code-style enforcement, deterministic builds, warnings as errors, package lock files, and locked CI restores.
- `server/Directory.Packages.props` enables central package management for `AngleSharp`, `Microsoft.AspNetCore.Mvc.Testing`, `Microsoft.Data.Sqlite`, `Microsoft.Extensions.Http.Resilience`, `Microsoft.NET.Test.Sdk`, `Microsoft.Playwright`, `Swashbuckle.AspNetCore`, `xunit.runner.visualstudio`, and `xunit.v3`.
- `.github/workflows/server-dotnet.yml` uses the `workflow_dispatch` trigger only and runs locked restore, Release build, test, and publish smoke steps.

### `.github/` and `public/`

`.github/` holds `CONTRIBUTING.md`, `PULL_REQUEST_TEMPLATE.md`, `SECURITY.md`, issue templates under `ISSUE_TEMPLATE/`, `workflows/extension-release.yml`, and `workflows/server-dotnet.yml`. `public/icons/` holds `icon16.png`, `icon48.png`, and `icon128.png`. `public/platforms/` holds `Khamsat.png`, `Mostql.png`, and `Nafezly.png`.

## Related documentation

- [Build, test, and release](../../13-build-test-release.md)
- [Folder structure](../folder-structure.md)
- [Browser permissions and privacy](../../12-browser-permissions-and-privacy.md)
