# Contributing to Rasid

Rasid is a cross-browser Manifest V3 extension built with WXT and TypeScript, paired with an optional ASP.NET Core SignalR backend in `server/`. Read this guide before opening an issue or pull request.

## Before you start

Follow these steps before writing code:

1. Search existing issues and pull requests to avoid duplicates.
2. Open an issue before starting large features, new platforms, permission changes, storage migrations, or broad refactors.
3. Read [README.md](../README.md), [docs/README.md](../docs/README.md), and the doc covering the module you plan to edit.
4. Keep secrets, AI API keys, personal marketplace data, browser profiles, and generated build outputs out of git.

## Current release scope

As of 2026-12-22 (`v1.3.1`), the repository covers these areas:

| Area                | Current scope                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| Browser targets     | Chrome MV3 and Firefox MV3                                                                                     |
| Supported platforms | Mostaql, Khamsat, and Nafezly                                                                                  |
| Languages           | Bilingual English and Arabic UI in the popup, dashboard, notifications, and injected platform panels           |
| AI modes            | ChatGPT bridge in standard builds. Direct AI provider mode only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true` is set |
| Realtime backend    | Default SignalR endpoint `https://rasid.runasp.net/jobNotificationHub` and admin broadcast reception           |
| Generated output    | `.wxt/`, `dist/`, and `.output/` are generated and must not be edited by hand                                  |

When a change expands platform support, permissions, AI destinations, storage keys, or release output, update the matching code, manifests, `README.md`, `PRIVACY.md`, `docs/16-store-review-notes.md`, and `docs/reference/` docs in the same pull request.

## Development setup

Install Node.js `20.19.0` or newer. If you work on the backend under `server/`, install .NET SDK `10.0.404` as pinned in `global.json`.

1. Install dependencies from the lockfile:

    ```bash
    npm ci
    ```

    `npm ci` runs `wxt prepare` through the `postinstall` script.

2. Start a development build or run a production build:

    ```bash
    npm run dev:chrome
    npm run dev:firefox
    npm run build
    ```

## Branch naming

Use short branch names with one of these prefixes:

- `feature/<name>`
- `fix/<name>`
- `docs/<name>`
- `refactor/<name>`
- `chore/<name>`

Open pull requests against `main` unless a maintainer asks for another target branch.

## Source boundaries

Keep new code inside its owning folder:

| Path             | Ownership                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `entrypoints/`   | WXT entrypoints for the background worker, popup, dashboard, content scripts, offscreen page, and bridge     |
| `src/app/`       | Composition roots, background message bus and handlers, content bootstraps, popup, and dashboard controllers |
| `src/entities/`  | Domain models, defaults, URL validators, SignalR defaults, and AI provider adapters                          |
| `src/features/`  | Monitoring, realtime, notifications, offscreen tasks, downloads, proposals, backup, and settings             |
| `src/platforms/` | Platform adapters, selectors, HTML parsers, feed definitions, bid tracker, export helpers, and content UI    |
| `src/shared/`    | Browser permissions, storage modules, DOM sanitization, i18n dictionaries, challenge detection, and parsers  |
| `public/`        | Static icons and platform logos copied into build output                                                     |
| `docs/`          | Architecture notes, guides, store-review notes, and source reference docs                                    |
| `.github/`       | Community guides, issue forms, pull request template, security policy, and CI workflows                      |

Keep entrypoints thin. Put shared behavior in the owning module under `src/` rather than duplicating logic inside entrypoints or UI controllers.

## Engineering standards

Follow these rules in every pull request:

- Keep Manifest V3 compatibility. Do not add remote script execution, `eval`, or `Function` constructors.
- Build DOM nodes safely instead of assigning `innerHTML`, `outerHTML`, or calling `insertAdjacentHTML`. ESLint enforces this rule in `src/`, `entrypoints/`, and `wxt.config.ts`.
- Keep `src/entities/` free of `wxt/browser`, `src/app/`, and `src/features/` imports.
- Keep Chrome offscreen behavior and Firefox local fallback behavior explicit and documented.
- Request only the permissions and host permissions that a feature needs. Preserve synchronous user activation in permission click handlers for Firefox and Zen Browser.
- Validate messages, senders, URLs, and payloads across content script, background, offscreen, storage, and network boundaries.
- Treat scraped HTML, AI responses, imported backups, SignalR payloads, and direct provider responses as untrusted until normalized.
- Keep proposal drafting and autofill under user control. Do not auto-submit marketplace proposals or ChatGPT prompts.
- Keep refactors separate from behavior fixes.
- Explain in the pull request why any new dependency or upgrade is necessary.

## Documentation requirements

Update docs in the same pull request when you change any of these areas:

- supported platform scope
- browser permissions, optional permissions, or host permissions
- content scripts or generated manifest fields
- storage keys, backup import and export behavior, or API key handling
- AI providers, prompt variables, or ChatGPT bridge behavior
- SignalR, admin broadcasts, polling intervals, notifications, downloads, or offscreen tasks
- popup, dashboard, localization, or content-script UI behavior
- build, test, packaging, or release scripts

Use [docs/README.md](../docs/README.md) to find the affected files.

## Verification

Run the extension checks before opening a release-facing pull request:

```bash
npm run format:check
npm run lint
npm test
npm run build
npm run lint:firefox
```

Run the backend checks when you change files under `server/`:

```bash
dotnet restore server/src/Rasid.Server.sln --locked-mode
dotnet build server/src/Rasid.Server.sln -c Release --no-restore
dotnet test server/src/Rasid.Server.sln -c Release --no-build
```

For backend release changes, also run the publish smoke check:

```bash
dotnet publish server/src/Rasid.Server.csproj -c Release --no-restore -o /tmp/rasid-server-publish
```

For browser-facing changes, test the affected area manually:

- Check popup actions, language switching, and status text.
- Check dashboard settings, prompts, backup, diagnostics, tracked projects, and the Mostaql bid tracker.
- Check content panels, theme adaptation, and autofill on each affected platform.
- Check desktop notifications, SignalR connection status, and polling fallback.
- Check ChatGPT bridge permission prompts and prompt injection. Check direct AI provider mode only in builds with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.
- Load `dist/chrome-mv3` in Chrome and `dist/firefox-mv3/manifest.json` in Firefox.

## Pull request expectations

Include these details in every pull request:

- Keep each pull request focused on one logical change.
- State the user impact and reviewer risk.
- Link the related issue when one exists.
- Call out permission, host permission, storage, privacy, AI, or generated manifest changes explicitly.
- List the exact commands you ran and note what you tested manually.
- Attach screenshots or short recordings for visible UI changes.
- Explain any skipped check and whether the skip relates to the change.

## Security reports

Do not report security vulnerabilities in public issues. Follow [.github/SECURITY.md](SECURITY.md).
