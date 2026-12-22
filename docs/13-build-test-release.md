# Build, test, and release

Follow these procedures to install dependencies, build, validate, package, and prepare a draft GitHub release for Rasid. Commands reflect the repository state as of 2026-12-22 (`v1.3.1`).

## Prerequisites

1. Install Node.js version `20.19.0` or newer. CI in `.github/workflows/extension-release.yml` runs Node.js `24`.
2. For optional backend work, install the .NET SDK matching `global.json` (`10.0.404` with `latestFeature` roll-forward).
3. Run `npm ci` to install dependencies and run `wxt prepare`.

## Run development builds

Start WXT in watch mode for Chrome or Firefox:

```bash
npm run dev:chrome
npm run dev:firefox
```

## Build extension outputs

Build Chrome, Firefox, or both targets:

```bash
npm run build:chrome
npm run build:firefox
npm run build
```

WXT writes unpacked bundles to `dist/chrome-mv3` and `dist/firefox-mv3`.

## Package release archives

Build browser ZIP archives with WXT or stage all release archives under `.output/`:

```bash
npm run zip:chrome
npm run zip:firefox
npm run release:zip
```

`npm run release:zip` runs `scripts/release-zip.mjs`, clears `.output/`, runs WXT ZIP builds for Chrome and Firefox, and moves the three expected archives into `.output/`. Both `scripts/release-zip.mjs` and `scripts/release-evidence.mjs` enable `shell: process.platform === 'win32'` so `npx` and `npm` execute correctly on Windows.

For `v1.3.1`, `.output/` must contain:

- `.output/rasid-v1.3.1-chrome-mv3.zip`
- `.output/rasid-v1.3.1-firefox-mv3.zip`
- `.output/rasid-v1.3.1-firefox-sources.zip`

## Run validation checks

Run individual checks during development or run `npm run release:check` before release:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test:typecheck
npm run test:unit
npm run test:integration
npm test
npm run test:coverage
npm run build
npm run lint:firefox
npm run test:e2e:chrome
npm run test:e2e:firefox
npm run release:check
```

`npm run lint` runs `npm run lint:ts` (`tsc -p tsconfig.json --noEmit --noUnusedLocals --noUnusedParameters`) followed by `eslint .`.

`npm test` runs `npm run test:typecheck`, `npm run test:unit`, and `npm run test:integration` using Vitest and WXT's Vitest plugin.

`npm run test:coverage` writes V8 coverage reports to `coverage/vitest`.

`npm run release:check` runs format check, lint, unit and integration tests, full build, Firefox lint, Chrome E2E tests, and Firefox E2E tests in order.

For Firefox E2E, install the Playwright Firefox browser binary once if missing:

```bash
npx playwright install firefox
```

## Validate the optional backend

When backend code under `server/` changes, run the locked restore, build, test, and publish sequence:

```bash
dotnet restore server/src/Rasid.Server.sln --locked-mode
dotnet build server/src/Rasid.Server.sln -c Release --no-restore
dotnet test server/src/Rasid.Server.sln -c Release --no-build
dotnet publish server/src/Rasid.Server.csproj -c Release --no-restore -o /tmp/rasid-server-publish
```

The backend targets `net10.0` with central package versions in `server/Directory.Packages.props`, build policy in `server/Directory.Build.props`, and tracked `packages.lock.json` files. Tests run on xUnit v3 through `Microsoft.Testing.Platform`.

## Inspect generated manifests

Open `dist/chrome-mv3/manifest.json` and `dist/firefox-mv3/manifest.json` after `npm run build` and verify every item:

1. `version` matches `package.json` (`1.3.1`).
2. Static `content_scripts` match only Mostaql, Khamsat, and Nafezly.
3. `permissions` contains `alarms`, `downloads`, `notifications`, `scripting`, and `storage`.
4. Chrome includes `offscreen` and `minimum_chrome_version: "120"`.
5. Firefox omits `offscreen` and includes `browser_specific_settings` with ID `rasid@mostaql-notifier`, Gecko `140.0`, `data_collection_permissions.required: ["websiteContent"]`, and Gecko Android `142.0`.
6. `host_permissions` contains only Mostaql, Khamsat, Nafezly, `https://rasid.runasp.net/*`, and `http://localhost/*`.
7. `optional_host_permissions` contains `https://chatgpt.com/*` and `https://chat.openai.com/*`, and omits OpenAI, Gemini, and Claude hosts in normal builds.
8. Firefox `optional_permissions` matches `optional_host_permissions`. Chrome omits `optional_permissions`.

## Run manual smoke tests

### Chrome

1. Load `dist/chrome-mv3` as an unpacked extension.
2. Open the popup, toggle between Arabic and English, run a manual check, run diagnostics, and toggle notifications.
3. Open the dashboard, switch language, verify RTL and LTR layouts, save settings, and test notifications and sound.
4. Open fixture or live Mostaql, Khamsat, and Nafezly pages to verify injected panels and autofill where safe.
5. Trigger the ChatGPT bridge workflow and confirm permission prompt, tab open or focus, and prompt insertion without auto-submit.

### Firefox

1. Load `dist/firefox-mv3/manifest.json` as a temporary add-on.
2. Repeat the popup, dashboard, language toggle, and content checks.
3. Confirm the ChatGPT permission button opens the native Gecko prompt.
4. Run `npm run lint:firefox` after building.

## Complete the release checklist

1. Confirm `package.json` and `CHANGELOG.md` carry the target version (`1.3.1`).
2. Run `npm ci`.
3. Run `npm run release:check`.
4. Inspect `dist/chrome-mv3/manifest.json` and `dist/firefox-mv3/manifest.json`.
5. Run `npm run release:zip`.
6. Run `npm run release:evidence -- 1.3.1`.
7. Run `npm run release:notes -- 1.3.1 .output/release-notes.md`.
8. Confirm `.output/` contains the three ZIP files, `SHA256SUMS.txt`, `release-evidence.json`, and `release-notes.md`.
9. Run the backend locked restore, build, test, and publish sequence when backend code changed.
10. Confirm `README.md`, `PRIVACY.md`, and store review notes match generated permissions and platform support.

## Trigger the GitHub draft release workflow

The release workflow at `.github/workflows/extension-release.yml` is manual only (`workflow_dispatch`). It uses `actions/checkout@v6`, `actions/setup-node@v6` (Node `24`), `actions/upload-artifact@v7`, `actions/download-artifact@v8`, and `actions/attest@v4`.

The backend workflow at `.github/workflows/server-dotnet.yml` is also manual only and uses `actions/checkout@v6` and `actions/setup-dotnet@v5`.

Set these `Extension Release` dispatch inputs:

- `version`: Target package version without the `v` prefix (for example `1.3.1`). Note that the workflow YAML default is still `1.0.0`, so enter the current version explicitly.
- `create_release`: Run once with `false` to validate packaging, then run with `true` to create the draft GitHub release.
- `generate_attestations`: Set `true` if you want GitHub artifact attestations generated for the ZIP files.

The workflow fails if `version` does not match `package.json`. It creates a draft GitHub release only. Chrome Web Store upload, Firefox AMO signing, and automated store submission remain outside this workflow.

Related docs:

- [Testing strategy](20-testing-strategy.md)
- [Store review notes](16-store-review-notes.md)
