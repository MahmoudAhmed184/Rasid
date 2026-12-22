# Adding a platform

Follow these steps to add a new freelance marketplace to Rasid. Adding a platform changes permissions, IPC allowlists, storage keys, localization, UI, and release manifests.

## Register the platform model and module

1. Add the platform ID, display name, and allowed hostname in `src/entities/platform/model.ts`. `src/platforms/platform-ids.ts` re-exports those definitions.
2. Add the platform ID to `SUPPORTED_MONITORING_PLATFORM_IDS` and `DEFAULT_MONITORED_PLATFORMS` in `src/entities/settings/model.ts`.
3. Create `src/platforms/<platform>/` with these files:
    - `adapter.ts`
    - `selectors.ts`
    - `feeds.ts`
    - `monitoring.ts`
    - `html-parser.ts`
    - `index.ts`
    - `content/data.ts`
    - `content/project-panel.ts`
    - `content/autofill.ts` (when autofill is supported)
4. Implement the contracts defined in `src/platforms/contracts.ts`.
5. Register the module, parser entry, monitoring adapter factory, and `realtime.supportsSignalR` flag in `src/platforms/registry.ts`.

## Wire entrypoints, permissions, and allowlists

1. Add a content entrypoint under `entrypoints/<platform>.content/` with `index.ts` and `style.css`, including `@media (prefers-reduced-motion: reduce)`.
2. Add the required HTTPS host pattern to `hostPermissions` in `wxt.config.ts`.
3. Add the hostname to `TRUSTED_CONTENT_SCRIPT_HOSTS` in `src/app/background/background-message-bus.ts`.
4. Add the hostname to `AI_CONTEXT_URL_HOSTS` in `src/app/background/background-messages.ts`.
5. Add the hostname to `NOTIFICATION_ALLOWED_HOSTS` in `src/features/notifications/service.ts`.
6. Add the hostname to `ZIP_ALLOWED_REMOTE_HOSTS` in `src/features/downloads/zip-downloads.ts` if exports fetch attachments from the platform.
7. Add the autofill storage key to `PLATFORM_AUTOFILL_KEYS` in `src/shared/storage/modules/proposal-state-storage.ts` and `BACKUP_RECOGNIZED_KEYS` in `src/app/dashboard/settings.ts` if autofill is supported.

## Wire UI and localization

1. Add the platform toggle row to `entrypoints/dashboard/index.html` and map its element ID in `PLATFORM_FIELD_IDS` inside `src/app/dashboard/settings.ts`.
2. Add the platform footer link to `entrypoints/popup/index.html` and update the column count of `.popup-footer` in `src/app/popup/popup.css` if adding a link.
3. Add Arabic and English labels in `src/shared/i18n/ar.ts` and `src/shared/i18n/en.ts`, and update `src/app/dashboard/i18n.ts`, `src/app/dashboard/projects.ts`, and `src/app/popup/index.ts`.

## Follow parser and content-script rules

Follow these implementation rules for every new platform module:

- Resolve all parsed URLs through `resolvePlatformUrl()` with `https:` and the platform host allowlist.
- Deduplicate parsed listings by stable project ID.
- Return partial project details from `parseProjectHtml()`, and return `null` when no useful field is found.
- Detect anti-bot challenge pages before parsing HTML.
- Scope injected UI with `matchPage()` and create DOM elements with `textContent`, never `innerHTML` or `insertAdjacentHTML`.
- Never submit marketplace forms automatically.
- Queue autofill drafts through the proposal repository and clear them after use or expiry.
- Pass any raw HTML strings through `parseSafeDocument()` or `sanitizeHtmlForParsing()` from `src/shared/dom/safe-html.ts`.

## Add tests and verify release readiness

1. Add HTML fixtures under `tests/fixtures/<platform>/`.
2. Add adapter, selector, HTML parser, and content-script tests under `tests/src/platforms/<platform>/`.
3. Update `tests/entrypoints/manifest-policy.test.ts` and `README.md`, `PRIVACY.md`, `docs/12-browser-permissions-and-privacy.md`, `docs/16-store-review-notes.md`, and `docs/17-privacy-and-security-model.md`.
4. Run `npm run release:check`.
5. Inspect `dist/chrome-mv3/manifest.json` and `dist/firefox-mv3/manifest.json` to confirm the host pattern and content script match only the intended marketplace.

Do not mark a platform as supported until every piece matches. That includes its module, registry entry, manifest host permission, IPC allowlists, UI controls, privacy disclosures, generated manifests, and tests.

Related docs:

- [Content scripts and platforms](09-content-scripts-and-platforms.md)
- [Module boundaries](05-module-boundaries.md)
