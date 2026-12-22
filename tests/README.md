# Rasid test suite

This guide explains how to run the Rasid test suite and locate test files at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22.

## Run extension tests

Run these commands from the repository root:

```bash
npm test
npm run test:typecheck
npm run test:unit
npm run test:integration
npm run test:coverage
```

`npm test` runs `test:typecheck`, `test:unit`, and `test:integration` in sequence.

- `test:typecheck` runs `tsc -p tests/tsconfig.json --noEmit`.
- `test:unit` runs Vitest on `tests/src/entities`, `tests/src/shared`, and `tests/src/platforms`.
- `test:integration` runs Vitest on `tests/src/app`, `tests/src/features`, and `tests/entrypoints`.
- `test:coverage` runs Vitest with the V8 provider and writes reports to `coverage/vitest`.

## Run browser end-to-end tests

For Chrome, build the extension first, then run the Playwright Chromium project:

```bash
npm run build:chrome
npm run test:e2e:chrome
```

For Firefox, install the Playwright Firefox browser once, then run the Firefox gate:

```bash
npx playwright install firefox
npm run test:e2e:firefox
```

`test:e2e:firefox` runs `build:firefox`, `lint:firefox`, the Vitest Firefox checks with `RASID_RUN_FIREFOX_BROWSER_SMOKE=1`, and the Playwright `firefox-browser` project. Run both browser projects together with `npm run test:e2e`.

## Run backend tests

Run these commands from the repository root to validate the optional `net10.0` SignalR backend:

```bash
dotnet restore server/src/Rasid.Server.sln --locked-mode
dotnet build server/src/Rasid.Server.sln -c Release --no-restore
dotnet test server/src/Rasid.Server.sln -c Release --no-build
```

The backend test project uses xUnit v3 and `Microsoft.Testing.Platform`, configured in [global.json](../global.json) and [Rasid.Server.Tests.csproj](../server/tests/Rasid.Server.Tests/Rasid.Server.Tests.csproj).

## Repository layout and file counts

The `tests/` directory contains 135 tracked files as of commit `c6bc9ec`. Regenerate these counts with `git ls-files`:

```bash
git ls-files tests | wc -l
git ls-files 'tests/src/**/*.test.ts' 'tests/src/*.test.ts' | wc -l
git ls-files 'tests/entrypoints/**/*.test.ts' 'tests/entrypoints/*.test.ts' | wc -l
git ls-files 'tests/e2e/chrome/*.spec.ts' | wc -l
git ls-files 'tests/e2e/firefox/*.spec.ts' 'tests/e2e/firefox/*.test.ts' | wc -l
git ls-files 'server/tests/**/*Tests.cs' | wc -l
```

Current breakdown across `tests/` and `server/tests/`:

- `tests/src/` has 101 Vitest test files, with 18 in `app`, 11 in `entities`, 26 in `features`, 24 in `platforms`, and 22 in `shared`.
- `tests/entrypoints/` has 5 Vitest test files covering background, bridge, Mostaql content, manifest policy, and test policy checks.
- `tests/e2e/chrome/` has 3 Playwright specs named `extension-smoke.spec.ts`, `end-to-end-workflows.spec.ts`, and `dashboard-screenshots.spec.ts`.
- `tests/e2e/firefox/` has 1 Playwright spec named `generated-pages.spec.ts` and 2 Vitest files named `manifest-smoke.test.ts` and `web-ext-run-smoke.test.ts`.
- `tests/fixtures/` has 12 deterministic HTML and JSON fixture files.
- `tests/support/` has 8 shared test helper files.
- `tests/` root and `tests/e2e/` hold `README.md`, `tsconfig.json`, and `extension-fixtures.ts`.
- `server/tests/Rasid.Server.Tests/` has 14 xUnit v3 `*Tests.cs` files plus project, lock, and factory helper files.

## Configuration files

- [vitest.config.ts](../vitest.config.ts) uses the Node environment, loads `tests/support/setup-vitest.ts`, enables `restoreMocks`, `clearMocks`, and `mockReset`, and excludes `tests/e2e/chrome/**`.
- [playwright.config.ts](../playwright.config.ts) uses `timeout: 45_000`, `workers: 1`, `fullyParallel: false`, and defines projects `chromium-extension` and `firefox-browser`.
- [tests/tsconfig.json](tsconfig.json) extends `tsconfig.json` with `allowJs: false`, `noEmit: true`, and `types: ['node', 'vitest']`.

## Fixture policy

Tests must not call live marketplaces, AI providers, ChatGPT, or external SignalR services. Use static fixtures, fake fetch handlers, fake browser APIs, fake storage, and Playwright route fulfillment.

## Notable test coverage

- `tests/src/shared/parsing/duration.test.ts` verifies compound Arabic durations, sub-day zero returns, and word-boundary matching.
- `tests/src/shared/i18n/i18n.test.ts` verifies Arabic and English key parity, literal `$` parameter interpolation, fallback behavior, date formatting, and browser locale detection.
- `tests/e2e/chrome/dashboard-screenshots.spec.ts` captures Arabic RTL and English LTR screenshots for dashboard tabs, popups, and injected platform panels into `screenshots/`, which Git ignores.
- `server/tests/Rasid.Server.Tests/` covers admin broadcasts, crawler retries, challenge fallback, endpoints, SQLite and in-memory caches, rate limiting, and startup validation. It also tests the SignalR hub, channel broadcasting, Khamsat freshness, and platform scrapers.
