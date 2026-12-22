# Module boundaries

Rasid enforces ownership boundaries so browser entrypoints stay thin, domain logic stays pure, and marketplace DOM code stays isolated.

## Ownership table

Each top-level directory owns a distinct slice of the extension.

| Area             | Owns                                                                                           | May import from                                                           | Must not own                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `entrypoints/`   | WXT entrypoint definitions and static CSS or HTML assets                                       | `src/app/**`, platform adapters for content script `matches`              | Business logic, storage normalization, or AI provider calls          |
| `src/app/`       | Composition roots, message bus, repositories, and UI or content bootstraps                     | `src/features/**`, `src/entities/**`, `src/platforms/**`, `src/shared/**` | Domain rules that fit in `src/features/` or `src/entities/`          |
| `src/entities/`  | Domain models, constants, AI provider contracts, and pure helpers                              | Other `src/entities/**` modules and pure shared types                     | `wxt/browser`, `src/app/**`, `src/features/**`, or platform DOM code |
| `src/features/`  | Use-case behavior                                                                              | `src/entities/**`, `src/shared/**`, and platform contracts or registry    | WXT entrypoint definitions                                           |
| `src/platforms/` | Marketplace selectors, HTML parsers, feeds, adapters, bid tracker, export, and content UI      | `src/entities/**`, `src/features/**` contracts, `src/shared/**`           | Cross-platform storage facades                                       |
| `src/shared/`    | Browser wrappers, storage modules, i18n, DOM helpers, parsing helpers, and challenge detection | `src/entities/**` for data shapes                                         | Feature orchestration or marketplace policy                          |

## Enforced ESLint rules

`eslint.config.mjs` enforces two static boundary rule sets on TypeScript files.

- In `src/**/*.ts`, `entrypoints/**/*.ts`, and `wxt.config.ts`, `no-restricted-syntax` blocks direct `innerHTML` and `outerHTML` assignments, `insertAdjacentHTML`, `eval`, and `Function` constructors.
- In `src/entities/**/*.ts`, `no-restricted-imports` blocks `wxt/browser`, `src/app/**`, and `src/features/**`.

`eslint.config.mjs` ignores `server/**`, `.agents/**`, vendor directories, and minified files.

## Entrypoint rule

Every file in `entrypoints/` keeps logic to wiring and WXT metadata.

- Import CSS or HTML assets.
- Create repositories or services.
- Call bootstrap functions from `src/app/`.
- Declare WXT metadata such as `matches` or `type: "module"`.

Current entrypoints follow this pattern.

- `entrypoints/background.ts` calls `createBackgroundApp()` and `registerBackgroundRuntimeMessageBus()`.
- `entrypoints/mostaql.content/index.ts`, `entrypoints/khamsat.content/index.ts`, and `entrypoints/nafezly.content/index.ts` call `bootstrapPlatformContent()` and `bootstrapPlatformAutofill()`.
- `entrypoints/chatgpt-bridge.ts` defines an unlisted script and calls `initChatgptBridge()`.
- `entrypoints/popup/main.ts` and `entrypoints/dashboard/main.ts` mount their controllers from `src/app/`.
- `entrypoints/offscreen/main.ts` calls `initOffscreen()`.

## Repository composition rule

`src/app/repositories/browser-repositories.ts` exports four scoped repository constructors.

- `createBrowserRepositories()` for the dashboard, exposing backup, monitoring, prompt, proposal, settings, tracking, and `extensionStorage`.
- `createPopupRepositories()` for the popup, exposing `monitoringRepository` and `extensionStorage`.
- `createPlatformContentRepositories()` for platform content scripts, exposing prompt, proposal, and tracking repositories only.
- `createChatGptBridgeRepositories()` for the ChatGPT bridge script, exposing `proposalRepository` only.

Content scripts and the ChatGPT bridge do not receive backup or settings repositories.

## Platform update checklist

Adding or modifying a shipped platform requires updating every matching layer together.

- Platform ID, hostname allowlist, and defaults in `src/entities/`.
- Host permissions in `wxt.config.ts` and sender allowlist in `src/app/background/background-message-bus.ts`.
- Content entrypoint under `entrypoints/<platform>.content/`.
- Adapter, monitoring, feed, HTML parser, selector, and content UI modules under `src/platforms/<platform>/`.
- Registration in `src/platforms/registry.ts` and `src/shared/storage/modules/proposal-state-storage.ts` if autofill is supported.
- Dashboard, popup, and notification icon and translation entries under `public/platforms/` and `src/shared/i18n/`.
- Privacy documentation, manifest validation, and unit, integration, and Playwright tests.

The current shipped platform modules are `mostaql`, `khamsat`, and `nafezly`.

## Shared utility rule

Modules under `src/shared/` stay independent of individual marketplaces and AI providers.

- `src/shared/browser/` wraps storage and permission APIs.
- `src/shared/storage/` owns storage keys, schema defaults, normalization, and module accessors.
- `src/shared/i18n/` owns English and Arabic dictionaries, `t()`, formatting helpers, and language state sync.
- `src/shared/dom/` owns form event helpers, HTML fragment helpers, `safe-html.ts`, and `icon-shim.css`.
- `src/shared/parsing/` owns Arabic date, duration, and number parsers.
- `src/shared/network/` owns challenge-page detection and abortable delay helpers.

Do not place marketplace selectors or AI provider adapters inside `src/shared/`.

## Related documents

- [Folder structure reference](reference/folder-structure.md)
- [Adding a platform](18-adding-a-platform.md)
