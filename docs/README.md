# Rasid documentation

This directory documents the Rasid WebExtension source tree as of 2026-12-22 at commit `c6bc9ec` and version `1.3.1`. The source code, build configuration, generated manifests, root README, and privacy policy are the source of truth.

## Recommended reading paths

Choose a starting document based on your role.

| Reader                 | Start with                                                               | Read next                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| New developer          | [Root README](../README.md)                                              | [Overview](01-overview.md), [Build, test, and release](13-build-test-release.md), [Folder structure reference](reference/folder-structure.md)   |
| Maintainer             | [Maintainer guide](15-maintainer-guide.md)                               | [Module boundaries](05-module-boundaries.md), [Storage and state](06-storage-and-state.md), [Testing strategy](20-testing-strategy.md)          |
| Store reviewer         | [Browser permissions and privacy](12-browser-permissions-and-privacy.md) | [Store review notes](16-store-review-notes.md), [Privacy and security model](17-privacy-and-security-model.md), [Privacy policy](../PRIVACY.md) |
| Platform contributor   | [Content scripts and platforms](09-content-scripts-and-platforms.md)     | [Adding a platform](18-adding-a-platform.md), platform source references under [`reference/source/`](reference/source/)                         |
| AI provider maintainer | [AI proposals and ChatGPT bridge](10-ai-proposals-and-chatgpt-bridge.md) | [AI provider maintenance](19-ai-provider-maintenance.md), [Entities source reference](reference/source/entities.md)                             |

## Main docs

These numbered documents explain architecture, runtime behavior, security, and release workflows.

| Document                                                                       | Topic                                                                                                             |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| [01-overview.md](01-overview.md)                                               | Product purpose, release status, supported platforms, browser targets, and repository scope.                      |
| [02-high-level-architecture.md](02-high-level-architecture.md)                 | Runtime components and how entrypoints, app modules, features, entities, platforms, and shared utilities connect. |
| [03-runtime-data-flow.md](03-runtime-data-flow.md)                             | Polling, SignalR realtime, notification, direct AI, ChatGPT bridge, content script, autofill, and backup flows.   |
| [04-low-level-design.md](04-low-level-design.md)                               | Composition roots, contracts, browser APIs, failure modes, and validation touchpoints.                            |
| [05-module-boundaries.md](05-module-boundaries.md)                             | Ownership rules, import boundaries, and ESLint checks across the source layout.                                   |
| [06-storage-and-state.md](06-storage-and-state.md)                             | Extension storage keys, schemas, normalizers, write serialization, backups, and secret handling.                  |
| [07-runtime-messaging.md](07-runtime-messaging.md)                             | Background and offscreen message contracts, validators, sender checks, and error behavior.                        |
| [08-background-runtime.md](08-background-runtime.md)                           | Background bootstrap, alarms, SignalR lifecycle, polling cycle, notifications, audio, and downloads.              |
| [09-content-scripts-and-platforms.md](09-content-scripts-and-platforms.md)     | Platform adapters, content scripts, page routing, autofill, theme styling, selectors, and HTML parsers.           |
| [10-ai-proposals-and-chatgpt-bridge.md](10-ai-proposals-and-chatgpt-bridge.md) | Prompt rendering, ChatGPT bridge, direct AI provider mode, API key storage, provider errors, and privacy notes.   |
| [11-ui-popup-dashboard.md](11-ui-popup-dashboard.md)                           | Popup and dashboard views, bilingual interface, accessibility, settings validation, and backup workflows.         |
| [12-browser-permissions-and-privacy.md](12-browser-permissions-and-privacy.md) | Manifest permissions, host permissions, browser differences, privacy boundaries, and review constraints.          |
| [13-build-test-release.md](13-build-test-release.md)                           | Setup, build, test, format, Firefox lint, packaging, generated manifests, and release checklist.                  |
| [14-troubleshooting.md](14-troubleshooting.md)                                 | Build, runtime, notification, SignalR, polling, AI, ChatGPT bridge, autofill, and export troubleshooting.         |
| [15-maintainer-guide.md](15-maintainer-guide.md)                               | Maintenance workflow, source-of-truth rules, change review, and platform, AI, storage, and release guardrails.    |
| [16-store-review-notes.md](16-store-review-notes.md)                           | Chrome Web Store and Firefox Add-ons review notes grounded in current manifest and code behavior.                 |
| [17-privacy-and-security-model.md](17-privacy-and-security-model.md)           | Data minimization, network destinations, storage boundaries, security controls, and residual risks.               |
| [18-adding-a-platform.md](18-adding-a-platform.md)                             | Steps and review gates for adding a new platform.                                                                 |
| [19-ai-provider-maintenance.md](19-ai-provider-maintenance.md)                 | Maintaining direct AI providers, prompts, ChatGPT bridge behavior, and provider error handling.                   |
| [20-testing-strategy.md](20-testing-strategy.md)                               | Automated tests, validation commands, manual smoke tests, and remaining coverage gaps.                            |
| [CHANGELOG.md](../CHANGELOG.md)                                                | Release notes used by the manual GitHub Release workflow.                                                         |

## Reference docs

These files provide per-folder and per-file lookup tables for the extension source tree.

| Document                                                                                                                       | Topic                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| [reference/folder-structure.md](reference/folder-structure.md)                                                                 | Folder ownership, runtime roles, imports, exports, and release relevance.                                     |
| [reference/source/entrypoints.md](reference/source/entrypoints.md)                                                             | WXT entrypoints, HTML and CSS assets, runtime contexts, and entrypoint functions.                             |
| [reference/source/app-background.md](reference/source/app-background.md)                                                       | Background app composition, message bus, message validators, and runtime handlers.                            |
| [reference/source/app-content.md](reference/source/app-content.md)                                                             | ChatGPT bridge and platform content bootstrap and service modules.                                            |
| [reference/source/app-dashboard.md](reference/source/app-dashboard.md)                                                         | Dashboard controllers and related UI files.                                                                   |
| [reference/source/app-popup.md](reference/source/app-popup.md)                                                                 | Popup controller and popup styling.                                                                           |
| [reference/source/entities.md](reference/source/entities.md)                                                                   | Domain models, AI providers, runtime, settings, and platform helpers.                                         |
| [reference/source/features-monitoring.md](reference/source/features-monitoring.md)                                             | Monitoring, filters, polling, realtime batch processing, and tracking repositories.                           |
| [reference/source/features-proposals.md](reference/source/features-proposals.md)                                               | Prompt repositories, proposal generation, prompt rendering, and backup and settings repositories.             |
| [reference/source/features-realtime-notifications-downloads.md](reference/source/features-realtime-notifications-downloads.md) | SignalR backend client, notifications, audio, downloads, offscreen tasks, and ZIP generation.                 |
| [reference/source/platforms-mostaql.md](reference/source/platforms-mostaql.md)                                                 | Mostaql adapter, monitoring, parser, content UI, export, bid tracker, and selectors.                          |
| [reference/source/platforms-khamsat.md](reference/source/platforms-khamsat.md)                                                 | Khamsat adapter, monitoring, parser, content panel, data extraction, and selectors.                           |
| [reference/source/platforms-nafezly.md](reference/source/platforms-nafezly.md)                                                 | Nafezly adapter, monitoring, parser, content panel, autofill, data extraction, and selectors.                 |
| [reference/source/shared-browser-storage.md](reference/source/shared-browser-storage.md)                                       | Browser storage clients, extension storage facade, storage modules, schema, keys, and snapshot normalization. |
| [reference/source/shared-dom-network-utils.md](reference/source/shared-dom-network-utils.md)                                   | DOM helpers, parsing helpers, challenge-page detection, icon shim, and config files.                          |

## Maintenance notes

Follow these rules when updating documentation in this directory.

- Trust current source code and generated manifest output over older documentation.
- Keep [README.md](../README.md), [PRIVACY.md](../PRIVACY.md), and this index synchronized when platform support, permissions, storage, AI behavior, or release steps change.
- Link only to files that exist in this repository. The previously linked `SOURCE_CODE_REVIEW.md` is not present at commit `c6bc9ec`.
