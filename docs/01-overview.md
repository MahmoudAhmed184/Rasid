# Overview

Rasid is a cross-browser Manifest V3 WebExtension. It monitors Arabic freelancing marketplaces and prepares user-reviewed proposals. This document describes the product scope as of 2026-12-22 at commit `c6bc9ec` and version `1.3.1`.

## Product purpose

Rasid helps users complete five tasks.

- Monitor supported marketplace feeds on Mostaql, Khamsat, and Nafezly.
- Receive individualized browser notifications for new opportunities that pass user filters.
- Track projects from supported marketplace pages.
- Draft proposals with reusable prompt templates through the ChatGPT bridge in standard builds, or through direct AI provider mode only when built with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.
- Export selected Mostaql project and message threads into bounded ZIP downloads.

The popup, dashboard, notifications, and injected platform controls support English and Arabic. Users switch language and document direction between left to right and right to left from the popup or dashboard. Rasid never submits marketplace proposals automatically.

## Current release status

The table below summarizes the repository state at version `1.3.1`.

| Area                    | Current state                                                           |
| ----------------------- | ----------------------------------------------------------------------- |
| Version                 | `1.3.1`                                                                 |
| Package name            | `rasid`                                                                 |
| Manifest name           | `Rasid \| راصد`                                                         |
| Build system            | WXT MV3 (`wxt` `^0.21.5`)                                               |
| Browser targets         | Chrome MV3 and Firefox MV3                                              |
| Supported platforms     | Mostaql, Khamsat, and Nafezly                                           |
| Interface languages     | Arabic (`ar`, right to left) and English (`en`, left to right)          |
| Default check interval  | 1 minute (clamped from 1 to 30 minutes)                                 |
| ChatGPT bridge hosts    | `chatgpt.com` and `chat.openai.com`                                     |
| Direct AI providers     | OpenAI, Gemini, and Claude only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true` |
| Default SignalR backend | `https://rasid.runasp.net/jobNotificationHub`                           |
| Optional backend tree   | `server/`, excluded from extension release packages                     |

## Supported platforms

Each supported platform ships with its own monitoring adapter, HTML parser, content script, and autofill handler.

| Platform | Monitoring                                   | Content script UI                         | Proposal source | Autofill | Export |
| -------- | -------------------------------------------- | ----------------------------------------- | --------------- | -------- | ------ |
| Mostaql  | Project feeds and detail parsing             | Project, message, home, and profile pages | Yes             | Yes      | Yes    |
| Khamsat  | Community request listing and detail parsing | Request page panel                        | Yes             | Yes      | No     |
| Nafezly  | Project listing and detail parsing           | Project page panel                        | Yes             | Yes      | No     |

## Browser targets

WXT builds separate Manifest V3 bundles for Chrome and Firefox from the same source tree.

| Browser             | Output directory   | Manifest and runtime details                                                                                                                                                                                                                        |
| ------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome and Chromium | `dist/chrome-mv3`  | Service worker background, `offscreen` permission, offscreen HTML page included, minimum Chrome version `120`.                                                                                                                                      |
| Firefox             | `dist/firefox-mv3` | Background-local task path without `offscreen`, Gecko ID `rasid@mostaql-notifier`, strict minimum version `140.0`, required `data_collection_permissions` value `websiteContent`, and `optional_permissions` alongside `optional_host_permissions`. |
| Firefox for Android | `dist/firefox-mv3` | Gecko Android strict minimum version `142.0`.                                                                                                                                                                                                       |

## Repository scope

Extension code and assets live in these paths.

- `entrypoints/` for WXT background, popup, dashboard, content, unlisted script, and offscreen entrypoints.
- `src/` for application wiring, domain entities, features, platform adapters, and shared utilities.
- `public/` for icons and platform images.
- Root config files such as `wxt.config.ts`, `package.json`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, and `playwright.config.ts`.
- `tests/` for unit, integration, and Playwright end-to-end tests.
- `docs/` for project and source reference documentation.

Generated or local-only directories stay out of version control.

- `.wxt/`
- `dist/`
- `.test-dist/`
- `node_modules/`

The `server/` directory contains the optional ASP.NET Core SignalR backend and xUnit tests. WXT excludes `server/` from the Firefox review source ZIP.

## Related documents

- [High-level architecture](02-high-level-architecture.md)
- [Browser permissions and privacy](12-browser-permissions-and-privacy.md)
- [Build, test, and release](13-build-test-release.md)
