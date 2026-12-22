# Maintainer guide

Use these checklists and rules to review changes, maintain platform and AI integrations, evolve storage, and ship releases as of 2026-12-22 (`v1.3.1`).

## Source of truth order

When sources disagree, trust them in this order:

1. Current source code and configuration (`wxt.config.ts`, `package.json`, `eslint.config.mjs`).
2. Generated manifests in `dist/chrome-mv3/manifest.json` and `dist/firefox-mv3/manifest.json`.
3. `PRIVACY.md`.
4. Maintained documents under `docs/`.

Update stale documentation whenever code changes behavior.

## Change review checklist

Check whether each pull request changes any of these areas:

- Supported platforms or marketplace selectors.
- Manifest permissions, `optional_permissions`, or host permissions.
- Storage keys, serialization order, or backup import and export behavior.
- Bilingual `ar` and `en` dictionary keys, RTL or LTR CSS rules, and popup span IDs.
- AI prompt templates, provider adapters, or ChatGPT bridge lifecycle.
- SignalR connection handling, admin broadcasts, or polling intervals.
- IPC sender authorization, HTML sanitization, or URL validation.
- Notifications, audio playback, offscreen RPC, or ZIP download bounds.
- Generated manifests, privacy disclosures, tests, or release scripts.

## Maintain platform modules

Keep marketplace selectors, parsers, and content scripts inside `src/platforms/<platform>/`:

- `selectors.ts`
- `html-parser.ts`
- `feeds.ts`
- `monitoring.ts`
- `adapter.ts`
- `content/*.ts`

Do not place platform-specific selectors in shared modules under `src/shared/` or `src/features/`.

## Maintain AI providers and the ChatGPT bridge

Own provider endpoints and response extraction in these files:

- `src/entities/ai/providers/openai.ts`
- `src/entities/ai/providers/gemini.ts`
- `src/entities/ai/providers/claude.ts`
- `src/entities/ai/providers/shared.ts`

Follow these maintenance rules:

1. Keep provider errors categorized with `AiProviderError` and omit API keys or raw prompts from error messages and logs.
2. Keep fetch timeouts active through response body reads by calling `fetchJsonWithTimeout()`.
3. Keep direct provider logic, provider host permissions, and dashboard direct controls gated behind `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.
4. Keep normal builds in ChatGPT bridge mode.
5. Update both `openChatBridgePrompt` in `src/app/background/background-runtime-handlers.ts` and `entrypoints/chatgpt-bridge.ts` whenever bridge lifecycle behavior changes.
6. Keep permission clicks in `src/app/dashboard/settings.ts` free of dynamic imports so Firefox and Zen Browser keep the user activation gesture.

## Maintain storage and security boundaries

When adding or changing storage keys:

1. Define the type in `src/shared/storage/schema.ts` or a dedicated module under `src/shared/storage/modules/`.
2. Add validation and normalization, including HTTPS host checks for stored URLs.
3. Serialize concurrent read-modify-write paths through a promise queue like `enqueueIngest` in `src/shared/storage/extension-storage.ts`.
4. Add the key to `SNAPSHOT_KEYS` in `src/shared/storage/storage-keys.ts` only if it belongs in the persistent snapshot.
5. Update `src/features/backup/repository.ts` and `BACKUP_RECOGNIZED_KEYS` in `src/app/dashboard/settings.ts` if backup files should carry the key.
6. Update `PRIVACY.md` and `docs/06-storage-and-state.md`.
7. Add or update Vitest tests under `tests/src/shared/storage/`.

ESLint enforces two repository-wide code boundaries in `eslint.config.mjs`:

- `src/**/*.ts`, `entrypoints/**/*.ts`, and `wxt.config.ts` forbid direct `innerHTML` or `outerHTML` assignment, `insertAdjacentHTML`, `eval`, and `Function` constructors.
- `src/entities/**/*.ts` forbids importing `wxt/browser`, `src/app/**`, and `src/features/**`.

Use `parseSafeDocument()` and `sanitizeHtmlForParsing()` from `src/shared/dom/safe-html.ts` before parsing untrusted HTML with `DOMParser`. Use `Object.hasOwn()` for dynamic dictionary lookups in `src/shared/i18n/` and prompt interpolation.

## Release a new version

1. Bump `version` in `package.json` and add the matching section to `CHANGELOG.md` in a pull request.
2. Run `npm run release:check`.
3. Run `npm run release:zip`.
4. Run `npm run release:evidence -- <version>`.
5. Run `npm run release:notes -- <version> .output/release-notes.md`.
6. Inspect `.output/` files and both generated manifests.
7. Run the locked backend restore, build, test, and publish sequence if backend code changed.
8. Confirm `README.md`, `PRIVACY.md`, store review notes, and generated manifests agree on permissions and platforms.
9. Dispatch `.github/workflows/extension-release.yml` with `version` set explicitly and `create_release=false` first, then `create_release=true` to create the draft GitHub release.

Chrome Web Store submission, Firefox AMO signing, automated browser-store uploads, and backend release artifacts stay outside the extension release workflow.

Related docs:

- [Adding a platform](18-adding-a-platform.md)
- [AI provider maintenance](19-ai-provider-maintenance.md)
- [Testing strategy](20-testing-strategy.md)
