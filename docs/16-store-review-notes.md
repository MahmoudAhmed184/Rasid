# Store review notes

This reference summarizes review-facing behavior for Chrome Web Store and Firefox AMO preparation as of 2026-12-22 for release `v1.3.1`. The current release workflow creates draft GitHub releases only. Chrome Web Store upload, Firefox AMO signing, and automated store submission remain outside repository scope.

## Generated manifest claims

`wxt.config.ts` generates these Manifest V3 fields:

- Extension name `Rasid | راصد` and short name `Rasid`.
- Version `1.3.1`, read directly from `package.json`.
- Chrome `minimum_chrome_version` is `120`.
- Firefox Gecko ID is `rasid@mostaql-notifier`.
- Firefox Gecko `strict_min_version` is `140.0`.
- Firefox Gecko `data_collection_permissions.required` is `['websiteContent']`.
- Firefox Gecko Android `strict_min_version` is `142.0`.
- Action popup (`popup/index.html`) and options page (`dashboard.html`, `open_in_tab: true`).
- Background entrypoint (`entrypoints/background.ts`).
- Three static content-script entrypoints are `khamsat.content`, `mostaql.content`, and `nafezly.content`.
- Unlisted ChatGPT bridge script (`entrypoints/chatgpt-bridge.ts`) injected on demand through `browser.scripting.executeScript` after optional host permission approval.
- Chrome-only offscreen document (`entrypoints/offscreen/index.html`), omitted from Firefox builds.

## Permission justifications

The table below gives the review justification for each declared API permission.

| Permission      | Review justification                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------- |
| `alarms`        | Schedules periodic job polling, SignalR health checks, lease rotation, and reconnect backoff.  |
| `downloads`     | Downloads generated ZIP exports and tracks Blob URL cleanup records.                           |
| `notifications` | Delivers individual job alerts, admin broadcast alerts, and user-triggered test notifications. |
| `scripting`     | Injects the packaged `/chatgpt-bridge.js` script on demand after optional host approval.       |
| `storage`       | Stores settings, seen and recent jobs, prompts, language, runtime state, and cleanup records.  |
| `offscreen`     | Chrome only. Runs audio playback, `DOMParser` HTML parsing, and ZIP Blob URL creation.         |

## Host permission justifications

Required host permissions cover three supported freelance marketplaces (`https://mostaql.com/*`, `https://khamsat.com/*`, `https://nafezly.com/*`), the default SignalR backend (`https://rasid.runasp.net/*`), and local backend development (`http://localhost/*`).

Optional host permissions cover `https://chatgpt.com/*` and `https://chat.openai.com/*`. Normal builds omit OpenAI, Gemini, and Claude API hosts. Provider hosts (`https://api.openai.com/*`, `https://generativelanguage.googleapis.com/*`, `https://api.anthropic.com/*`) appear only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.

Firefox builds emit the same optional origins in both `optional_permissions` and `optional_host_permissions` for Gecko MV3 compatibility. Chrome builds emit `optional_host_permissions` only.

## Remote code and bundled assets

The extension does not download or execute remote scripts. WXT and Vite bundle extension dependencies into the generated output. Network calls fetch marketplace HTML, SignalR events, admin messages, the Cairo stylesheet from `fonts.googleapis.com` in popup and dashboard CSS, and explicitly requested attachments or side-build AI responses.

## Privacy disclosure synchronization

Keep these files aligned whenever permissions, hosts, or stored data change:

- [`../README.md`](../README.md)
- [`../PRIVACY.md`](../PRIVACY.md)
- [Browser permissions and privacy](12-browser-permissions-and-privacy.md)
- [Privacy and security model](17-privacy-and-security-model.md)
- Generated `dist/chrome-mv3/manifest.json` and `dist/firefox-mv3/manifest.json`

## Firefox review checks

Run these checks before preparing a Firefox submission or source upload:

1. Run `npm run build:firefox`.
2. Run `npm run lint:firefox`.
3. Confirm `dist/firefox-mv3/manifest.json` omits `offscreen`.
4. Confirm `optional_permissions` and `optional_host_permissions` list only ChatGPT hosts in normal builds.
5. Confirm `browser_specific_settings.gecko.id` is `rasid@mostaql-notifier`.
6. Confirm `browser_specific_settings.gecko.strict_min_version` is `140.0` and `gecko_android.strict_min_version` is `142.0`.
7. Confirm `browser_specific_settings.gecko.data_collection_permissions.required` contains `websiteContent`.
8. Confirm the generated Firefox background bundle omits Chrome-only rich notification `buttons` fields.
9. Confirm `rasid-v1.3.1-firefox-sources.zip` excludes `coverage/**`, `playwright-report/**`, `server/**`, `test-results/**`, and `tests/**`.

## Chrome review checks

Run these checks before preparing a Chrome Web Store submission:

1. Run `npm run build:chrome`.
2. Confirm `dist/chrome-mv3/manifest.json` includes `minimum_chrome_version: "120"`.
3. Confirm `permissions` includes `offscreen`.
4. Confirm `optional_permissions` is absent and `optional_host_permissions` lists only ChatGPT hosts in normal builds.
5. Confirm the offscreen document runs only `audio.play-notification`, `downloads.create-zip-url`, `downloads.revoke-object-url`, `monitoring.parse-listing-html`, and `monitoring.parse-project-html`.

Related docs:

- [Build, test, and release](13-build-test-release.md)
- [Privacy and security model](17-privacy-and-security-model.md)
