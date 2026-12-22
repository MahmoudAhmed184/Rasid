# Repository guidelines

## Project structure and module organization

This repository contains a WXT Manifest V3 browser extension and an ASP.NET Core SignalR backend. Extension entrypoints live in `entrypoints/` for the popup, dashboard, content scripts, background worker, unlisted ChatGPT bridge, and Chrome offscreen document.

Shared TypeScript code lives in `src/`:

- `src/app/` wires entrypoints and UI controllers.
- `src/entities/` holds domain models, defaults, and AI provider adapters.
- `src/features/` holds monitoring, realtime, notification, download, proposal, backup, and settings logic.
- `src/platforms/` contains marketplace adapters, selectors, HTML parsers, and page scripts for Mostaql, Khamsat, and Nafezly.
- `src/shared/` contains browser helpers, DOM sanitization, internationalization, network checks, Arabic parsing, and storage modules.

Static icons and platform images live in `public/`. Tests mirror source ownership under `tests/src/`, `tests/entrypoints/`, and `tests/e2e/`. Fixtures and test helpers live in `tests/fixtures/` and `tests/support/`. Backend code lives in `server/src/`, and backend tests live in `server/tests/Rasid.Server.Tests/`.

## Build, test, and development commands

Run these commands from the repository root:

- `npm run dev:chrome` starts WXT development mode for Chrome MV3.
- `npm run dev:firefox` starts WXT development mode for Firefox MV3.
- `npm run build` builds Chrome MV3 and Firefox MV3 outputs into `dist/`.
- `npm test` runs test typechecking, Vitest unit tests, and Vitest integration tests.
- `npm run test:e2e:chrome` runs Playwright Chromium extension smoke and screenshot tests.
- `npm run test:e2e:firefox` builds Firefox MV3, lints it with `web-ext`, runs Firefox Vitest checks, and runs Playwright Firefox page tests.
- `npm run release:check` runs the full extension release gate.
- `dotnet restore server/src/Rasid.Server.sln --locked-mode` restores backend packages from lock files.
- `dotnet build server/src/Rasid.Server.sln -c Release --no-restore` builds the backend.
- `dotnet test server/src/Rasid.Server.sln -c Release --no-build` runs backend xUnit tests.

## Coding style and naming conventions

Use TypeScript ESM. Keep modules inside the `src/entities`, `src/features`, `src/platforms`, and `src/shared` boundaries enforced by `eslint.config.mjs`. Entity modules must not import `wxt/browser`, `src/app`, or `src/features`. Avoid `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, and `Function` in source files and entrypoints.

Follow `.editorconfig` and `.prettierrc.json`: UTF-8 encoding, LF line endings, 4-space indentation, single quotes, semicolons, ES5 trailing commas, and 100-column line wrapping. Run `npm run format:check` and `npm run lint` before broad changes. Use `npm run lint:fix` for automatic ESLint fixes.

The backend targets `net10.0` with nullable reference types, analyzers, and warnings as errors enabled in `server/Directory.Build.props`. The repository pins .NET SDK `10.0.404` in `global.json`.

## Testing guidelines

Name Vitest test files `*.test.ts` and Playwright test files `*.spec.ts`. Keep tests deterministic. Do not call live marketplaces, AI providers, ChatGPT, or external SignalR servers. Use fixtures, fakes, and Playwright route fulfillment instead. Place new tests next to the matching ownership folder, such as `tests/src/platforms/khamsat/adapter.test.ts`.

## Commit and pull request guidelines

Recent commits use Conventional Commits such as `fix(storage): ...`, `feat(i18n): ...`, `docs(release): ...`, and `chore(release): ...`. Write imperative subjects and add a scope when useful.

In every pull request, describe the change, list the commands you ran, and link related issues. Attach screenshots or recordings for visible popup, dashboard, or content-script changes. Call out backend configuration, permission, storage, or release changes explicitly.

## Security and configuration tips

Do not commit secrets, API keys, local marketplace data, or generated build output. To override backend settings locally, copy `server/src/appsettings.example.json` to the ignored file `server/src/appsettings.json`. Replace `AdminToken` outside local development, and do not use `AllowAll` CORS in production.
