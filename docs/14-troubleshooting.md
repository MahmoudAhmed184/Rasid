# Troubleshooting

Use these tables to diagnose and fix common build, runtime, AI, content-script, and export issues as of 2026-12-22 (`v1.3.1`).

## Install and build

| Symptom                                              | Cause to check                                                       | Action                                                                                  |
| ---------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| TypeScript cannot find WXT types                     | `.wxt/` directory is missing                                         | Run `npm ci` or `npm run postinstall`.                                                  |
| Firefox lint fails because source dir is missing     | `dist/firefox-mv3` has not been built                                | Run `npm run build:firefox`.                                                            |
| Build logs a Firefox offscreen skip warning          | `wxt.config.ts` removes the Chrome-only `offscreen` entrypoint       | Ignore the warning. Firefox does not use the `offscreen` permission or page.            |
| Prettier flags Markdown files under `server/`        | `.prettierignore` ignores only `server/**/bin/` and `server/**/obj/` | Format the flagged file or fix its formatting before running `npm run format:check`.    |
| Windows release script fails spawning `npx` or `npm` | Older script version lacked Windows shell handling                   | Confirm you are on `v1.3.1` or newer, which sets `shell: process.platform === 'win32'`. |
| Node version error during install or test            | Local Node.js is older than `20.19.0`                                | Upgrade to Node.js `20.19.0` or newer (CI uses Node.js `24`).                           |

## Runtime and notifications

| Symptom                               | Cause to check                                                                               | Action                                                                                        |
| ------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| No notifications appear               | Browser notification permission, extension toggle, quiet hours, filters, or platform toggles | Check browser settings, `#toggleNotificationsBtn`, quiet hours, and **Smart Filters**.        |
| Manual check returns no jobs          | Platform fetch error, challenge response (HTTP 202 or marker), or already-seen job IDs       | Run popup diagnostics and inspect `lastMonitoringErrors` in runtime state.                    |
| SignalR never connects                | Default backend reachability or `notificationMode`                                           | Confirm `https://rasid.runasp.net/jobNotificationHub` is reachable and mode is not `polling`. |
| Polling mode remains active           | `notificationMode` is `polling`, or SignalR is in fallback state after disconnect            | Switch `notificationMode` to `auto` or `signalr` and save settings.                           |
| Clicking a notification opens nothing | Payload expired or was consumed, or URL failed HTTPS marketplace host validation             | Confirm the URL uses `https:` on `mostaql.com`, `khamsat.com`, or `nafezly.com`.              |
| Dashboard save blocks on hidden modal | Older build validated `#promptModal` fields during settings save                             | Confirm you are on `v1.3.1` or newer, which excludes `#promptModal` from settings validation. |
| Notification sound never resolves     | Older build lacked fallback timer cleanup when audio hardware is suspended                   | Confirm `audio-service.ts` resolves via the `maxDurationMs + 100` fallback timer.             |

## AI providers and ChatGPT bridge

| Symptom                                                | Cause to check                                                                                   | Action                                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Direct AI provider mode is unavailable                 | Build lacks `WXT_ENABLE_UNSAFE_DIRECT_AI=true`                                                   | Rebuild with `WXT_ENABLE_UNSAFE_DIRECT_AI=true` only for local side builds. Normal builds force bridge. |
| Direct mode reports missing API key                    | `aiApiKeySecret` is empty or browser session restarted                                           | Re-enter the key in **Advanced Settings**. Session keys do not persist across browser restarts.         |
| Direct mode reports missing model                      | `#aiModel` is empty                                                                              | Enter a valid model identifier and save.                                                                |
| Direct mode fails on host permission                   | Optional provider host permission is missing                                                     | Save settings again or grant the provider host permission when prompted.                                |
| Provider returns authentication, rate, or safety error | Invalid key, quota limit, model mismatch, timeout, or Gemini `promptFeedback` block              | Verify key, model, and quota. Requests abort after 45 seconds including response body reads.            |
| Firefox or Zen shows no ChatGPT permission dialog      | Dynamic import or async gap broke transient user activation before `permissions.request()`       | Update to `v1.2.1` or newer and click the ChatGPT permission button in **Advanced Settings**.           |
| Bridge prompt does not appear on ChatGPT               | Host is not `chatgpt.com` or `chat.openai.com`, permission denied, prompt expired, or tab closed | Check `#aiChatUrl`, grant permission, and confirm the 5-minute TTL on `pendingChatGptPrompt`.           |
| Bridge prompt appears but is not submitted             | Expected behavior                                                                                | Review and submit the prompt manually. Rasid never clicks the send button.                              |

## Content scripts and autofill

| Symptom                           | Cause to check                                                           | Action                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Platform panel does not render    | URL does not match `matchPage()`, selector drifted, or mount is deferred | Inspect page selectors under `src/platforms/<platform>/selectors.ts`.                            |
| Autofill does not populate fields | Page project ID differs from the queued draft project ID                 | Re-trigger autofill from the matching project or tracked card.                                   |
| Autofill keeps retrying           | Target form fields are not mounted in the DOM yet                        | Wait for page hydration or update the platform form selectors.                                   |
| Autofill clears without applying  | Queued draft expired or targeted another project                         | Queue a fresh draft for the active project.                                                      |
| Labels stay in the wrong language | Stored `language` differs from active UI state                           | Toggle the language button in the popup or dashboard to sync `language` and `settings.language`. |

## Exports and downloads

| Symptom                                               | Cause to check                                                                                                | Action                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ZIP contains `.error.txt` entries                     | Attachment fetch failed, timed out after 15s, exceeded size limits, or redirected off allowlisted HTTPS hosts | Read the error text inside each `.error.txt` entry. Limits are 10 MiB per file and 50 MiB total. |
| Export skips entries with a `skipped-files.error.txt` | Input exceeded `MAX_ZIP_ENTRIES` (`80`)                                                                       | Split the export into smaller batches of 80 entries or fewer.                                    |
| Filename changed to `rasid-export.zip`                | Name contained only dots or matched a Windows reserved device name                                            | Provide a non-reserved filename before exporting.                                                |
| Blob URL remains tracked after download               | Cleanup record awaits download completion or interruption reconciliation                                      | Reopen the background worker or wait for `downloads.onChanged` reconciliation.                   |

## Run diagnostic commands

Run the standard validation commands to isolate build, lint, test, or backend failures:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run lint:firefox
dotnet restore server/src/Rasid.Server.sln --locked-mode
dotnet build server/src/Rasid.Server.sln -c Release --no-restore
dotnet test server/src/Rasid.Server.sln -c Release --no-build
```

Scan for platform references or sensitive storage and feature symbols:

```bash
rg -n "mostaql|khamsat|nafezly" README.md docs src entrypoints wxt.config.ts
rg -n "pendingChatGptPrompt|aiApiKeySecret|adminMessages|openChatBridgePrompt|WXT_ENABLE_UNSAFE_DIRECT_AI" src README.md PRIVACY.md docs
```

Related docs:

- [Background runtime](08-background-runtime.md)
- [AI proposals and ChatGPT bridge](10-ai-proposals-and-chatgpt-bridge.md)
