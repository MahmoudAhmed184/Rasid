# Testing strategy

This reference documents the automated test inventory, validation commands, browser end-to-end checks, and known coverage gaps as of 2026-12-22 at commit `c6bc9ec` (`v1.3.1`).

## Test file inventory

At commit `c6bc9ec`, `tests/` contains 135 tracked files, including 108 Vitest `*.test.ts` files and 4 Playwright `*.spec.ts` files. The backend test project contains 14 xUnit v3 `*Tests.cs` files.

Regenerate these counts with:

```bash
git ls-files tests/ | wc -l
git ls-files 'tests/**/*.test.ts' | sort | awk -F/ '{if ($2=="src") print $1"/"$2"/"$3; else print $1"/"$2}' | uniq -c
git ls-files 'tests/**/*.spec.ts' | sort
git ls-files 'server/tests/**/*Tests.cs' | wc -l
```

| Suite directory                   | Test files | Scope                                                                                                                |
| --------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------- |
| `tests/src/entities`              | 11         | AI chat URLs, provider adapters and registry, job identity, platform URL allowlists, runtime, SignalR, clamps.       |
| `tests/src/shared`                | 22         | Permissions, storage modules, safe HTML sanitization, i18n, challenge detection, Arabic date and duration parsing.   |
| `tests/src/platforms`             | 24         | Mostaql, Khamsat, and Nafezly adapters, selectors, HTML parsers, bid tracker, autofill, export, and registry.        |
| `tests/src/app`                   | 18         | Background message bus and handlers, content bootstrap, dashboard modules, popup, offscreen, and repositories.       |
| `tests/src/features`              | 26         | Backup, ZIP downloads and cleanup, monitoring filters and polling, notifications, audio, proposals, SignalR.         |
| `tests/entrypoints`               | 5          | Background, ChatGPT bridge, Mostaql content, manifest permission policy, and test policy guards.                     |
| `tests/e2e/firefox` (Vitest)      | 2          | Generated Firefox manifest smoke (`manifest-smoke.test.ts`) and `web-ext run` install (`web-ext-run-smoke.test.ts`). |
| `tests/e2e/chrome` (Playwright)   | 3          | `extension-smoke.spec.ts`, `end-to-end-workflows.spec.ts`, and `dashboard-screenshots.spec.ts`.                      |
| `tests/e2e/firefox` (Playwright)  | 1          | `generated-pages.spec.ts` rendering generated `popup.html` and `dashboard.html` in headless Firefox.                 |
| `server/tests/Rasid.Server.Tests` | 14         | xUnit v3 tests for endpoints, admin broadcasts, startup validation, rate limiting, SQLite cache, and scrapers.       |

Recent test additions through `v1.3.1` include:

- `tests/src/shared/parsing/duration.test.ts` covering compound Arabic durations (`شهر و 15 يوم`, `سنة و 6 أشهر`, `أسبوع و 3 أيام`, `أسبوعين و يومين`), ignoring hours, minutes, and seconds, and avoiding false substring matches (`عامة`, `عامل`).
- `tests/src/shared/dom/safe-html.test.ts` covering hardened HTML sanitization before `DOMParser`.
- `tests/src/app/background/background-message-bus.test.ts` covering privileged IPC sender checks.
- `tests/src/app/dashboard/settings.test.ts` covering hidden prompt modal exclusion from settings validation.
- `tests/e2e/chrome/dashboard-screenshots.spec.ts` capturing Arabic (`rtl`) and English (`ltr`) screenshots across dashboard tabs, prompt modal, popup states, and fixture-routed content panels.

## Validation commands

Run the extension and backend checks with these commands:

```bash
npm run test:typecheck
npm run test:unit
npm run test:integration
npm run test:coverage
npm run test:e2e:chrome
npm run test:e2e:firefox
npm run typecheck
npm run lint
npm test
npm run format:check
npm run build
npm run lint:firefox
npm run release:check
dotnet restore server/src/Rasid.Server.sln --locked-mode
dotnet build server/src/Rasid.Server.sln -c Release --no-restore
dotnet test server/src/Rasid.Server.sln -c Release --no-build
```

For backend release changes, add a publish smoke check:

```bash
dotnet publish server/src/Rasid.Server.csproj -c Release --no-restore -o /tmp/rasid-server-publish
```

`vitest.config.ts` runs tests in the `node` environment with `WxtVitest()` and `tests/support/setup-vitest.ts`. Coverage writes `text`, `html`, and `json-summary` reports to `coverage/vitest`.

## Browser end-to-end tests

`playwright.config.ts` defines two serial projects (`workers: 1`, 45-second timeout, 1 retry on CI):

- `chromium-extension` runs `tests/e2e/chrome/*.spec.ts` against a persistent Chromium context loading `dist/chrome-mv3`. Route fulfillment mocks Mostaql, Khamsat, and Nafezly pages with no live network traffic.
- `firefox-browser` runs `tests/e2e/firefox/*.spec.ts` in headless Firefox against generated `popup.html` and `dashboard.html` files in `dist/firefox-mv3`.

`npm run test:e2e:firefox` chains four steps:

1. `npm run build:firefox`
2. `npm run lint:firefox` (`web-ext lint --source-dir dist/firefox-mv3`)
3. `RASID_RUN_FIREFOX_BROWSER_SMOKE=1 vitest run --config vitest.config.ts tests/e2e/firefox`
4. `playwright test --config playwright.config.ts --project=firefox-browser`

`tests/e2e/firefox/web-ext-run-smoke.test.ts` installs `dist/firefox-mv3` as a temporary add-on in headless Firefox through `web-ext run`. It also runs against Zen Browser when `RASID_E2E_FIREFOX_PATH` is set or `/usr/bin/zen-browser` exists.

## Manual smoke tests

Run these manual checks in both Chrome and Firefox before release:

- Load the generated build.
- Open the popup, toggle between Arabic and English, and run a manual check and diagnostics.
- Open the dashboard, switch language, save settings, and confirm RTL and LTR layout.
- Export and import a backup JSON file.
- Test notifications and notification sound.
- Verify injected panels on supported marketplace pages.
- Verify ChatGPT bridge permission prompt, tab opening or focus, and prompt insertion without auto-submit.
- Verify admin-message notification and popup banner behavior when backend broadcast contracts change.

## Determinism rule

Tests must remain deterministic. Do not call live marketplaces, AI provider APIs, ChatGPT, or external SignalR services from automated tests. Use HTML or JSON fixtures, fakes, and Playwright route fulfillment.

## Coverage gaps

Automated tests do not yet cover these runtime behaviors in full:

- MV3 service-worker suspension and resume cycles.
- Native browser notification display UI and operating-system aggregation.
- Native downloads shelf UI and Blob URL cleanup across real download events.
- Chrome offscreen document creation in a live browser context.
- Firefox MV3 service-worker lifecycle beyond temporary add-on installation.
- Full popup and dashboard accessibility tree audits.
- Every content-script DOM state on every supported platform page type.
- Live SignalR hub negotiation and reconnect inside a browser.

Related docs:

- [Build, test, and release](13-build-test-release.md)
- [Maintainer guide](15-maintainer-guide.md)
