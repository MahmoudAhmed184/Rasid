# Content scripts and platforms

Rasid ships static content scripts for Mostaql, Khamsat, and Nafezly, plus an unlisted ChatGPT bridge script injected on demand. This reference reflects commit `c6bc9ec` on 2026-12-22.

## Entrypoints

Each platform entrypoint wires its adapter, stylesheet, and scoped content repositories.

| Entrypoint                             | Manifest match pattern  | Adapter          | Stylesheet                              |
| -------------------------------------- | ----------------------- | ---------------- | --------------------------------------- |
| `entrypoints/mostaql.content/index.ts` | `https://mostaql.com/*` | `mostaqlAdapter` | `entrypoints/mostaql.content/style.css` |
| `entrypoints/khamsat.content/index.ts` | `https://khamsat.com/*` | `khamsatAdapter` | `entrypoints/khamsat.content/style.css` |
| `entrypoints/nafezly.content/index.ts` | `https://nafezly.com/*` | `nafezlyAdapter` | `entrypoints/nafezly.content/style.css` |

`entrypoints/chatgpt-bridge.ts` is an unlisted script compiled to `/chatgpt-bridge.js`. The background worker injects it into `chatgpt.com` or `chat.openai.com` through `browser.scripting.executeScript()` after optional host permission approval.

## Platform adapter contract

`PlatformAdapter` in `src/platforms/contracts.ts` defines these properties and methods.

- `id`, `displayName`, and `matches`
- `isContextValid()`
- `matchPage({ url, document })`
- Optional `getObservationTargets({ page, document })`
- `extractProposalSource({ page, document, url })`
- `ui` array of `PlatformUiContribution` objects
- `applyProposalAutofill({ page, document, draft })`

`PlatformMonitoringAdapter` is separate and defines `id`, `displayName`, `debugProbeUrl`, optional `hydrationDelayMs`, `resolveFeeds(settings)`, `parseListingHtml(html)`, and `parseProjectHtml(html)`.

## Content bootstrap

`bootstrapPlatformContent()` in `src/app/content/bootstrapPlatformContent.ts` manages UI contribution lifecycles.

- Checks `adapter.isContextValid()` and tears down listeners and mounts if the extension context invalidates.
- Polls `adapter.matchPage()` every `500` ms to detect client-side route changes.
- Mounts contributions matching the current `PlatformPage.kind` and retries `deferred` contributions at `[250, 750, 1500, 3000]` ms delays.
- Observes `adapter.getObservationTargets()`, falling back to `document.documentElement` for up to `12000` ms when no adapter targets are connected.
- Suspends observers and timers on bfcache `pagehide` and restores them on `pageshow`.

`bootstrapPlatformAutofill()` in `src/app/content/bootstrapPlatformAutofill.ts` manages queued proposal drafts.

- Runs only when `adapter.matchPage()` returns `kind: "project"`.
- Polls every `500` ms and observes adapter-scoped DOM targets.
- Subscribes to `onQueuedAutofillChanged()` so queueing a new draft resets `autofillCompleted` and restarts polling.
- Discards drafts older than 5 minutes (`DEFAULT_AUTOFILL_MAX_AGE_MS`).
- Calls `adapter.applyProposalAutofill()` when `draft.projectId === page.projectId`.
- Clears the queued draft, stops polling, and disconnects its `MutationObserver` once autofill returns `kind: "applied"`.
- Tears down or pauses listeners on `pagehide` and resumes on persisted `pageshow` if autofill is still pending.

`createPlatformContentServices()` clamps `AiRequestContext` string fields, caps tags at `30` and attachments at `10`, and slices bridge prompts to `20000` characters before calling background message helpers.

## Platform-specific details

Each shipped marketplace owns its feeds, UI contributions, parsers, and autofill logic.

| Platform | Monitored feeds                                                                                                                                    | Hydration delay | Page UI contributions                                                                                      | Autofill behavior                                                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mostaql  | `https://mostaql.com/projects?sort=latest` when `all` is enabled, or `category=development` and `category=ai-machine-learning` feeds when selected | `3000` ms       | Project sidebar, project export, message export, home statistics and monitored projects, and profile tools | Fills amount, duration, and optional proposal textarea inside `#add-proposal-form` or the document, highlights controls, and scrolls the form into view |
| Khamsat  | `https://khamsat.com/community/requests`                                                                                                           | `2000` ms       | Request panel (`khamsat.project-panel`)                                                                    | Fills reply textarea, dispatches keyboard and form events, highlights the control, and scrolls into view                                                |
| Nafezly  | `https://nafezly.com/projects`                                                                                                                     | `1000` ms       | Project panel (`nafezly.project-panel`) deferred until the offer section exists                            | Requires `authMeta` content `"1"`. Fills proposal textarea, optional distinct amount input, and optional duration input                                 |

Two more Mostaql modules live inside `src/platforms/mostaql/` and `entrypoints/mostaql.content/style.css`.

- `src/platforms/mostaql/content/export.ts` builds localized project and message ZIP exports with `MAX_ZIP_FILES = 80`.
- `src/platforms/mostaql/bid-tracker.ts` fetches up to `20` pages of `https://mostaql.com/dashboard/bids?page=<n>&sort=latest` and parses safe HTML fragments.
- `entrypoints/mostaql.content/style.css` defines `--rasid-*` CSS custom properties for light mode, dark mode selectors (`[data-bs-theme='dark']`, `[data-theme='dark']`, `html.dark`, `body.dark`), and `@media (prefers-color-scheme: dark)`.

All three content scripts update injected action labels when the active language switches between Arabic and English through `src/shared/i18n/`.

## Selectors and parser separation

Selectors and parsers remain isolated per marketplace.

- Selectors live in `src/platforms/mostaql/selectors.ts`, `src/platforms/khamsat/selectors.ts`, and `src/platforms/nafezly/selectors.ts`.
- Monitoring HTML parsers (`src/platforms/*/html-parser.ts`) run on fetched, pruned HTML in the offscreen document or background-local context using `parseSafeDocument()`.
- Page content extractors (`src/platforms/*/content/*.ts`) read the live DOM inside static content scripts.

## Security notes

- Platform URL helpers (`src/entities/platform/url.ts` and `src/entities/platform/model.ts`) enforce HTTPS and allowlisted hostnames, stripping credentials and hashes.
- Background `generateProposal` validation rejects project or attachment URLs outside `khamsat.com`, `mostaql.com`, and `nafezly.com`.
- Autofill writes field values and dispatches form events. It never submits marketplace forms.
- Mostaql exports escape HTML values and validate asset URLs before passing entries to `downloadZip`.

## Related documents

- [Adding a platform](18-adding-a-platform.md)
- [Mostaql platform reference](reference/source/platforms-mostaql.md)
- [Khamsat platform reference](reference/source/platforms-khamsat.md)
- [Nafezly platform reference](reference/source/platforms-nafezly.md)
