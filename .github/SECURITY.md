# Security policy

Rasid is a browser extension that reads supported marketplace pages, stores operational state in browser storage, injects the ChatGPT bridge script after optional host permission approval, and writes drafted proposal text into pages for manual review. Direct AI provider requests run only in builds compiled with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`. Report vulnerabilities privately so maintainers can investigate and fix them before public disclosure.

## Supported versions

This table lists which repository versions receive security fixes as of 2026-12-22:

| Version                                  | Supported |
| ---------------------------------------- | --------- |
| Current `main` branch                    | Yes       |
| Latest GitHub release (`v1.3.1`)         | Yes       |
| Older releases and unpublished snapshots | No        |

## Reporting a vulnerability

Do not open a public issue for a vulnerability.

Use GitHub private vulnerability reporting if it is enabled on this repository. If it is not enabled, open a public issue asking maintainers for a private contact channel. Leave out exploit details, secrets, personal data, account details, and marketplace content.

Include these details in a private report:

- affected browser, browser version, and extension build version
- affected extension or backend area
- exact reproduction steps
- impact and attacker prerequisites
- whether the issue affects website content, extension storage, IPC sender checks, AI provider requests, downloads, notifications, or proposal text
- sanitized logs or screenshots
- a suggested fix or mitigation, if you have one

## Security scope

These issues are in scope:

- unauthorized access to extension storage or session API keys
- unsafe backup import or export behavior
- unsafe content script, DOM sanitization, runtime message sender, or URL validation behavior
- unexpected network destinations or host permission handling
- remote code execution or dynamic code execution paths
- unsafe use of `browser.scripting.executeScript` or optional ChatGPT host permissions
- unsafe backend admin broadcast authentication, token comparison, CORS defaults, or admin message notification links
- generated proposal text submitted without user action
- download or ZIP packaging behavior that bypasses size, count, host, redirect, or filename limits

These issues are out of scope:

- attacks requiring physical access to an unlocked machine with no other vulnerability
- marketplace account compromises unrelated to Rasid
- AI provider output quality issues with no security impact
- unsupported browsers or modified builds
- social engineering with no technical vulnerability in this repository

## Maintainer handling

When maintainers receive a private report, they triage it before any public discussion and reproduce it against `main`. They prepare the fix on a private branch or GitHub security advisory when needed. If the fix changes behavior, permissions, or data handling, they update `README.md`, `PRIVACY.md`, `docs/16-store-review-notes.md`, and the matching `docs/reference/` files in the same change.
