# Folder structure reference

This snapshot reflects commit `c6bc9ec`, package version `1.3.1`, and `429` tracked files as of `2026-12-22`.

This reference lists the tracked folders and root files in the Rasid repository.

## Regenerating tree counts

Run these commands from the repository root to reproduce the tracked file list and counts:

```bash
git rev-parse --short HEAD
git ls-files | sort
git ls-files | wc -l
git ls-files | awk -F/ '{if(NF==1) print "(root)"; else print $1}' | sort | uniq -c | sort -k2
git ls-files src/ entrypoints/ tests/ server/ | awk -F/ '{if(NF>=2) print $1"/"$2}' | sort | uniq -c | sort -k2
```

## Top-level summary

| Path           | Tracked files | Role                                                    |
| -------------- | ------------- | ------------------------------------------------------- |
| `(root)`       | 18            | Manifest config, package metadata, lint, test, and docs |
| `.github/`     | 8             | Contribution docs, issue forms, and CI workflows        |
| `design/`      | 2             | Source icon artwork                                     |
| `docs/`        | 36            | Architecture guides and source references               |
| `entrypoints/` | 14            | WXT entrypoints for Chrome and Firefox                  |
| `public/`      | 6             | Packaged icons and platform logos                       |
| `scripts/`     | 3             | Release ZIP, evidence, and changelog scripts            |
| `server/`      | 70            | Optional ASP.NET Core SignalR backend                   |
| `src/`         | 137           | Extension TypeScript modules and CSS                    |
| `tests/`       | 135           | Vitest, Playwright, fixture, and support files          |

## Root files

The repository root holds 18 tracked files:

| Path                   | Purpose                                                          | Runtime role                  | Release relevance                                  |
| ---------------------- | ---------------------------------------------------------------- | ----------------------------- | -------------------------------------------------- |
| `AGENTS.md`            | Contributor and agent repository rules                           | Tooling guidance              | None                                               |
| `CHANGELOG.md`         | Release history parsed by `scripts/release-notes.mjs`            | Documentation                 | Source for release notes                           |
| `.editorconfig`        | Encoding, line ending, and indentation rules                     | Editor and style config       | Keeps diffs aligned with Prettier                  |
| `eslint.config.mjs`    | ESLint flat config and ignore rules                              | Static checks                 | Release gate through `npm run lint`                |
| `.gitignore`           | Excludes build, test, and local secret files                     | Repository hygiene            | Keeps generated files out of git                   |
| `global.json`          | Pins .NET SDK `10.0.404` and `Microsoft.Testing.Platform` runner | Backend toolchain             | Required by backend CI and local backend builds    |
| `LICENSE`              | Repository license                                               | Legal metadata                | Included in release package                        |
| `package.json`         | Package version `1.3.1`, scripts, dependencies, and Node engine  | Build and test tooling        | Source of truth for version and commands           |
| `package-lock.json`    | Locked npm dependency graph                                      | Install reproducibility       | Required for `npm ci`                              |
| `playwright.config.ts` | Playwright configuration for Chromium and Firefox projects       | Browser end-to-end testing    | Release gate through end-to-end scripts            |
| `.prettierignore`      | Prettier ignore patterns                                         | Formatting config             | Release gate through `npm run format:check`        |
| `.prettierrc.json`     | Prettier formatting rules with 4-space tabs and single quotes    | Formatting config             | Release gate through `npm run format:check`        |
| `PRIVACY.md`           | Extension privacy disclosure                                     | Documentation                 | Store review documentation                         |
| `README.md`            | Project overview and setup instructions                          | Documentation                 | Repository entry page                              |
| `tsconfig.json`        | TypeScript config extending `.wxt/tsconfig.json`                 | Typechecking                  | Release gate through `typecheck` and `lint:ts`     |
| `tsconfig.test.json`   | Shared TypeScript config for test compilation                    | Test typechecking             | Supports `tests/tsconfig.json`                     |
| `vitest.config.ts`     | Vitest unit and integration configuration                        | Test runner                   | Release gate through `npm test`                    |
| `wxt.config.ts`        | WXT config, manifest builder, and SignalR Vite plugin            | Build-time manifest generator | Owns permissions, host permissions, and ZIP layout |

Do not place secrets, generated output, or runtime business logic in root configuration files.

## `entrypoints/`

The `entrypoints/` directory contains 14 tracked files. Keep entrypoints thin, import page CSS, and delegate behavior to `src/app/`.

| Path                                    | Purpose                                                | Runtime role                                |
| --------------------------------------- | ------------------------------------------------------ | ------------------------------------------- |
| `entrypoints/background.ts`             | WXT module background entrypoint                       | Background service worker or script         |
| `entrypoints/chatgpt-bridge.ts`         | WXT unlisted script for ChatGPT prompt injection       | Injected after optional permission approval |
| `entrypoints/dashboard/index.html`      | Arabic RTL dashboard and options shell                 | Extension options tab                       |
| `entrypoints/dashboard/main.ts`         | Dashboard mount script                                 | Calls `bootstrapDashboard()`                |
| `entrypoints/khamsat.content/index.ts`  | Khamsat content script entrypoint                      | Runs at `document_idle`                     |
| `entrypoints/khamsat.content/style.css` | Khamsat injected panel and RTL or LTR styles           | Content script stylesheet                   |
| `entrypoints/mostaql.content/index.ts`  | Mostaql content script entrypoint                      | Runs at `document_idle`                     |
| `entrypoints/mostaql.content/style.css` | Mostaql injected modal, toast, and sidebar styles      | Content script stylesheet                   |
| `entrypoints/nafezly.content/index.ts`  | Nafezly content script entrypoint                      | Runs at `document_idle`                     |
| `entrypoints/nafezly.content/style.css` | Nafezly injected panel and RTL or LTR styles           | Content script stylesheet                   |
| `entrypoints/offscreen/index.html`      | Chrome-only offscreen document with `wxt.include` meta | Excluded from Firefox builds by WXT hook    |
| `entrypoints/offscreen/main.ts`         | Starts the offscreen RPC listener                      | Calls `initOffscreen()`                     |
| `entrypoints/popup/index.html`          | Arabic RTL extension action popup shell                | Extension action popup                      |
| `entrypoints/popup/main.ts`             | Popup mount script                                     | Calls `bootstrapPopup()`                    |

Do not place storage normalizers, direct AI provider implementations, or platform DOM parsers inside `entrypoints/`.

## `src/`

The `src/` directory contains 137 tracked files split across five layers.

### `src/app/`

`src/app/` contains 22 tracked files for application composition and UI bootstraps.

| Path                                                | Purpose                                                           |
| --------------------------------------------------- | ----------------------------------------------------------------- |
| `src/app/background/background-message-bus.ts`      | Sender authorization and `browser.runtime.onMessage` listener     |
| `src/app/background/background-messages.ts`         | Typed background message contracts, validators, and callers       |
| `src/app/background/background-runtime-handlers.ts` | Action handler implementations for background tasks               |
| `src/app/background/create-background-services.ts`  | Background composition root and ingestion queues                  |
| `src/app/chatgpt-bridge/index.ts`                   | ChatGPT DOM input lookup, prompt insertion, and stability watcher |
| `src/app/content/bootstrapPlatformAutofill.ts`      | Queued autofill polling, mutation watching, and re-arming         |
| `src/app/content/bootstrapPlatformContent.ts`       | Route polling, deferred retries, and UI contribution mounting     |
| `src/app/content/createPlatformContentServices.ts`  | Adapter from repositories and messages to content services        |
| `src/app/dashboard/bid-tracker.ts`                  | Mostaql bid tracker panel and live countdowns                     |
| `src/app/dashboard/connection.ts`                   | Dashboard connection status indicator controller                  |
| `src/app/dashboard/dashboard-bids.css`              | Bid tracker cards, timeline, and countdown styles                 |
| `src/app/dashboard/dashboard.css`                   | Main dashboard layout, RTL or LTR rules, and modal styles         |
| `src/app/dashboard/i18n.ts`                         | Applies Arabic and English translations across dashboard DOM      |
| `src/app/dashboard/index.ts`                        | Dashboard composition root and language switcher                  |
| `src/app/dashboard/projects.ts`                     | Overview tracked projects list and quick autofill launcher        |
| `src/app/dashboard/prompts.ts`                      | Prompt card list and accessible prompt editor modal               |
| `src/app/dashboard/settings.ts`                     | Settings form, validation, permissions, diagnostics, and backup   |
| `src/app/dashboard/tabs.ts`                         | Accessible tab bar controller with RTL and LTR arrow keys         |
| `src/app/offscreen/bootstrap-offscreen.ts`          | Chrome offscreen RPC listener bootstrap                           |
| `src/app/popup/index.ts`                            | Popup controller, admin banner, diagnostics, and i18n             |
| `src/app/popup/popup.css`                           | Popup monochrome layout, 3-column footer grid, and RTL or LTR CSS |
| `src/app/repositories/browser-repositories.ts`      | Scoped repository factories for pages, popup, content, and bridge |

Do not place platform selectors, AI provider endpoint details, or storage schema definitions in `src/app/`.

### `src/entities/`

`src/entities/` contains 18 tracked files for domain types, constants, and pure helpers.

| Path                                   | Purpose                                                           |
| -------------------------------------- | ----------------------------------------------------------------- |
| `src/entities/ai/chat-url.ts`          | ChatGPT bridge URL allowlist and normalization                    |
| `src/entities/ai/model.ts`             | `AiProviderId` and `AiRequestContext` types                       |
| `src/entities/ai/prompt.ts`            | `AI_PROMPT_VARIABLES` list and prompt types                       |
| `src/entities/ai/provider-adapter.ts`  | Provider adapter contracts and `AiProviderError`                  |
| `src/entities/ai/provider-registry.ts` | Registry factory for OpenAI, Gemini, and Claude adapters          |
| `src/entities/ai/providers/claude.ts`  | Anthropic Messages API adapter                                    |
| `src/entities/ai/providers/gemini.ts`  | Google Gemini `generateContent` adapter                           |
| `src/entities/ai/providers/openai.ts`  | OpenAI Responses API adapter                                      |
| `src/entities/ai/providers/shared.ts`  | Timeouts, body-read abort handling, and output extractors         |
| `src/entities/job/identity.ts`         | Qualified `platform:id` key helpers for jobs and projects         |
| `src/entities/job/model.ts`            | `JobCategory`, `ProjectAttachment`, `JobRecord`, `TrackedProject` |
| `src/entities/monitoring/model.ts`     | `ExtensionStats` model                                            |
| `src/entities/platform/model.ts`       | Platform IDs, display names, URL normalization, and drafts        |
| `src/entities/platform/url.ts`         | Generic hostname allowlist and URL resolution helper              |
| `src/entities/prompt/model.ts`         | `PromptTemplate` model                                            |
| `src/entities/runtime/model.ts`        | SignalR state union and `RuntimeState` model                      |
| `src/entities/runtime/signalr.ts`      | Default SignalR URL and URL redaction helper                      |
| `src/entities/settings/model.ts`       | Settings model, platform defaults, and polling clamps             |

Do not place browser API calls, DOM selectors, or feature orchestration in `src/entities/`.

### `src/features/`

`src/features/` contains 31 tracked files organized by use case.

| Subfolder                     | Files | Purpose                                                                 |
| ----------------------------- | ----- | ----------------------------------------------------------------------- |
| `src/features/backup/`        | 1     | Backup export and import repository                                     |
| `src/features/downloads/`     | 2     | ZIP object URL creation and download cleanup service                    |
| `src/features/monitoring/`    | 8     | HTML fetching, polling cycle, realtime batching, filters, repositories  |
| `src/features/notifications/` | 2     | Browser notifications and notification audio playback                   |
| `src/features/offscreen/`     | 2     | Offscreen protocol manager and local or document task handlers          |
| `src/features/proposals/`     | 11    | Prompt and proposal repositories, templates, bridge, and direct runners |
| `src/features/realtime/`      | 4     | SignalR constants, reducer, effects, and manager                        |
| `src/features/settings/`      | 1     | Settings repository wrapper                                             |

### `src/platforms/`

`src/platforms/` contains 36 tracked files for marketplace adapters, parsers, and content UI.

| Path                                      | Files | Purpose                                                                     |
| ----------------------------------------- | ----- | --------------------------------------------------------------------------- |
| `src/platforms/contracts.ts`              | 1     | Shared adapter, monitoring, page, and content service interfaces            |
| `src/platforms/monitoring-html-parser.ts` | 1     | Offscreen and local HTML parser bridge                                      |
| `src/platforms/platform-ids.ts`           | 1     | Re-export of platform ID and URL helpers from `src/entities/platform/model` |
| `src/platforms/registry.ts`               | 1     | Registered monitoring adapter list                                          |
| `src/platforms/khamsat/`                  | 8     | Khamsat adapter, feeds, selectors, parser, monitoring, and project panel    |
| `src/platforms/mostaql/`                  | 15    | Mostaql adapter, bid tracker, feeds, parser, export, profile, and sidebar   |
| `src/platforms/nafezly/`                  | 9     | Nafezly adapter, feeds, selectors, parser, autofill, and project panel      |

Do not place unsupported platform code or cross-platform storage modules in `src/platforms/`.

### `src/shared/`

`src/shared/` contains 30 tracked files for shared infrastructure helpers.

| Subfolder             | Files | Purpose                                                                |
| --------------------- | ----- | ---------------------------------------------------------------------- |
| `src/shared/browser/` | 2     | Storage clients, session restriction, and optional host permissions    |
| `src/shared/dom/`     | 4     | Form events, HTML fragment queries, icon shim CSS, and safe HTML tools |
| `src/shared/i18n/`    | 4     | Arabic (`ar.ts`) and English (`en.ts`) dictionaries, types, and `t()`  |
| `src/shared/network/` | 2     | Anti-bot challenge page detection and async delay helper               |
| `src/shared/parsing/` | 3     | Arabic date, duration, and budget or hiring-rate parsers               |
| `src/shared/storage/` | 15    | Storage facade, schema, keys, snapshot normalization, and 11 modules   |

The 11 storage modules in `src/shared/storage/modules/` cover admin messages, AI secrets, download cleanups, jobs, monitoring, notification payloads, prompts, proposal state, runtime state, settings, and tracking.

## `public/` and `design/`

The `public/` directory holds 6 static files copied into extension builds. The `design/` directory holds 2 source artwork files that are not packaged into builds.

- `public/icons/icon16.png`
- `public/icons/icon48.png`
- `public/icons/icon128.png`
- `public/platforms/Khamsat.png`
- `public/platforms/Mostql.png`
- `public/platforms/Nafezly.png`
- `design/icons/6009084e-662d-4bb2-b27d-95a0c6c89c24.png`
- `design/icons/Chrome Radar R Emblem.png`

Do not place remote code, secrets, or generated build archives in `public/`.

## `scripts/` and `.github/`

The `scripts/` directory contains 3 release helper scripts.

- `scripts/release-evidence.mjs` generates release verification evidence metadata from build outputs.
- `scripts/release-notes.mjs` extracts a version section from `CHANGELOG.md`.
- `scripts/release-zip.mjs` runs `wxt zip` for Chrome and Firefox and moves versioned archives into `.output/`.

The `.github/` directory contains 8 tracked files.

- `.github/CONTRIBUTING.md`
- `.github/PULL_REQUEST_TEMPLATE.md`
- `.github/SECURITY.md`
- `.github/ISSUE_TEMPLATE/bug_report.yml`
- `.github/ISSUE_TEMPLATE/config.yml`
- `.github/ISSUE_TEMPLATE/feature_request.yml`
- `.github/workflows/extension-release.yml`
- `.github/workflows/server-dotnet.yml`

## `docs/`

`docs/` contains 36 tracked markdown files:

- `docs/README.md` and 20 numbered guides (`docs/01-overview.md` through `docs/20-testing-strategy.md`).
- `docs/reference/folder-structure.md`.
- 14 source reference files under `docs/reference/source/`.

## `tests/`

`tests/` contains 135 tracked files for deterministic unit, integration, policy, fixture, and browser end-to-end tests. Tests do not call live marketplaces, AI providers, ChatGPT, or external SignalR services.

| Path                  | Files | Purpose                                                                |
| --------------------- | ----- | ---------------------------------------------------------------------- |
| `tests/README.md`     | 1     | Test guide and conventions                                             |
| `tests/tsconfig.json` | 1     | TypeScript config for test typechecking                                |
| `tests/e2e/`          | 7     | Chrome and Firefox smoke, workflow, screenshot, and manifest tests     |
| `tests/entrypoints/`  | 5     | Background, bridge, content, manifest policy, and test policy checks   |
| `tests/fixtures/`     | 12    | Local AI JSON, backup JSON, and marketplace HTML fixtures              |
| `tests/src/`          | 101   | Unit and integration suites mirroring `src/`                           |
| `tests/support/`      | 8     | Fake browser, fake storage, HTML, timer, assertion, and loader helpers |

Key end-to-end and unit additions include `tests/e2e/chrome/dashboard-screenshots.spec.ts`, `tests/e2e/chrome/end-to-end-workflows.spec.ts`, `tests/e2e/extension-fixtures.ts`, `tests/e2e/firefox/web-ext-run-smoke.test.ts`, `tests/src/app/dashboard/bid-tracker.test.ts`, `tests/src/shared/i18n/i18n.test.ts`, and `tests/src/shared/parsing/duration.test.ts`.

## `server/`

`server/` contains 70 tracked files for the optional ASP.NET Core SignalR backend targeting `net10.0`. Extension docs treat backend-only capabilities as unshipped until extension source, registry, config, UI, privacy docs, and generated manifests also ship them.

| Path                               | Files | Purpose                                                                                                     |
| ---------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------- |
| `server/Directory.Build.props`     | 1     | Analyzers, style enforcement, warnings as errors, and locked CI restore                                     |
| `server/Directory.Packages.props`  | 1     | Central NuGet package versions                                                                              |
| `server/.gitignore`                | 1     | Backend ignore patterns                                                                                     |
| `server/LICENSE`                   | 1     | Backend license                                                                                             |
| `server/README.md`                 | 1     | Backend overview and local run steps                                                                        |
| `server/docs/backend-reference.md` | 1     | Detailed backend runtime, broadcast, and validation reference                                               |
| `server/src/`                      | 46    | Solution, project, lock file, contracts, crawler, endpoints, hubs, options, platforms, storage, and workers |
| `server/tests/Rasid.Server.Tests/` | 18    | xUnit v3 test project, lock file, and backend test suites                                                   |

`server/src/Storage/` contains `ISeenJobCache.cs`, `InMemorySeenJobCache.cs`, and `SqliteSeenJobCache.cs`. The matching test suites live under `server/tests/Rasid.Server.Tests/`.

`global.json` pins .NET SDK `10.0.404` with `latestFeature` roll-forward, prerelease SDKs disabled, and `Microsoft.Testing.Platform` configured as the test runner. `.github/workflows/server-dotnet.yml` runs manual `workflow_dispatch` checks for locked restore, Release build, Release test, and publish smoke.

## Generated and ignored folders

These folders are not tracked in git:

| Path            | Generated by              | Notes                                           |
| --------------- | ------------------------- | ----------------------------------------------- |
| `.wxt/`         | `wxt prepare`             | Generated WXT TypeScript and build config files |
| `dist/`         | WXT build commands        | Built Chrome and Firefox MV3 directories        |
| `.output/`      | `scripts/release-zip.mjs` | Packaged release ZIPs and evidence output       |
| `coverage/`     | `npm run test:coverage`   | Vitest coverage output                          |
| `node_modules/` | `npm install` or `npm ci` | Installed npm packages                          |
