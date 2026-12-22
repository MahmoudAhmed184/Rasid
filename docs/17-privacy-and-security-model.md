# Privacy and security model

This explanation describes the architectural privacy boundaries, security controls, and residual risks in Rasid as of 2026-12-22 for release `v1.3.1`. It complements [`../PRIVACY.md`](../PRIVACY.md).

## Why the extension minimizes stored and transmitted data

Rasid separates operational extension state from credentials and short-lived prompts. Persistent settings in `browser.storage.local` never keep a direct-mode API key, because `settings.aiApiKey` is wiped before persistence and written to `browser.storage.session` under `aiApiKeySecret`. Normal builds disable direct AI provider mode completely. That prevents Rasid from storing or sending user API keys unless a maintainer explicitly builds with `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.

In ChatGPT bridge mode, Rasid never sends a prompt directly to an external API and never submits the ChatGPT form automatically. The user reviews and sends the prompt manually after approving the optional ChatGPT host permission.

## Local storage categories

Persistent snapshot keys in `SNAPSHOT_KEYS` (`src/shared/storage/storage-keys.ts`) store:

- `settings` and `notificationsEnabled`
- `seenJobs`, `recentJobs`, and `stats`
- `trackedProjects`
- `prompts` and `proposalTemplate`
- `runtime` (SignalR and monitoring status)

Other local storage keys handle language, transient workflows, and auxiliary data:

- `language` stores the active `ar` or `en` choice and is included in backups alongside `SNAPSHOT_KEYS`.
- `mostaql_pending_autofill`, `khamsat_pending_autofill`, and `nafezly_pending_autofill` hold queued autofill drafts and are included in backups.
- `pendingChatGptPrompt` holds one short-lived ChatGPT prompt (maximum 20,000 characters, 5-minute TTL, validated `targetHost`), is excluded from backups, and is removed on backup import.
- `adminMessages` stores up to 20 deduplicated backend broadcast messages, stays outside backups, and marks messages read when dismissed.
- `notification:<notificationId>` and `download-cleanup:<downloadId>` track notification click targets and pending Blob URL revocations.

Session storage holds `aiApiKeySecret` only for the active browser session. Backup exports omit it, and backup imports clear it.

## Network destinations

The table below summarizes outbound traffic and why each destination receives data.

| Destination                   | Data sent                                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Mostaql, Khamsat, and Nafezly | Unauthenticated `GET` requests for polling feeds, content-script DOM reads, authenticated Mostaql bid tracking, and exports.  |
| SignalR backend               | Opens `https://rasid.runasp.net/jobNotificationHub` to receive job batches and admin messages. Sends no prompts or proposals. |
| OpenAI, Gemini, and Claude    | Direct AI provider mode side builds only. Sends rendered prompt JSON with a user-supplied session key after host approval.    |
| ChatGPT hosts                 | Injected `/chatgpt-bridge.js` writes the prompt into the page DOM after optional host approval for manual user review.        |
| Google Fonts                  | Popup and dashboard CSS load the Cairo font stylesheet from `https://fonts.googleapis.com/` with no extension storage data.   |

## Security controls

Rasid enforces defense in depth across messaging, parsing, URL handling, storage, prompts, and exports.

- **IPC sender authorization.** `src/app/background/background-message-bus.ts` checks `sender.id` and classifies senders into `extension`, `content`, or `untrusted`. Trusted HTTPS content scripts (`mostaql.com`, `khamsat.com`, `nafezly.com`, `chatgpt.com`, `chat.openai.com`) may invoke only `generateProposal`, `openChatBridgePrompt`, and `downloadZip`. Unrecognized senders receive `Untrusted message sender.` before payload dispatch.
- **Offscreen RPC isolation.** The background message bus ignores `isOffscreenProtocolMessage()` envelopes synchronously, and `src/features/offscreen/manager.ts` validates task names, request IDs, payloads, and responses for every offscreen task.
- **HTML sanitization.** `src/shared/dom/safe-html.ts` strips `<script>` tags (including unclosed tags, up to ten passes) before and after comment removal so comment markers in script strings cannot hide markup. Attribute scanning strips `on*` event handlers and blocks `javascript:`, `vbscript:`, and `data:text/html` values after decoding entities and removing ASCII control characters.
- **ESLint DOM restrictions.** `eslint.config.mjs` blocks direct `innerHTML` or `outerHTML` assignment, `insertAdjacentHTML`, `eval`, and `Function` constructors in `src/**/*.ts`, `entrypoints/**/*.ts`, and `wxt.config.ts`.
- **URL allowlists.** `normalizeSupportedPlatformUrl()`, `normalizeNotificationUrl()`, `isAllowedAiContextUrl()`, and `parseAllowedRemoteUrl()` enforce `https:` and allowlisted marketplace hosts. `normalizeAiChatUrl()` restricts ChatGPT bridge URLs to `https:` on `chatgpt.com` or `chat.openai.com` and strips credentials and fragments. `redactSignalRUrl()` accepts only `http:` or `https:` URLs and strips query strings, fragments, and credentials. `normalizePendingBridgePromptRecord()` validates stored bridge prompt `id`, timestamps, expiry, and `targetHost`. The popup admin banner checks `http:` or `https:` via `isSafeHttpUrl()`.
- **Prototype pollution guards.** `src/shared/i18n/index.ts` and `src/features/proposals/prompt-template-registry.ts` use `Object.hasOwn()` for dynamic key lookups. Translation interpolation uses a callback replacer so `$` sequences stay literal.
- **Prompt injection containment.** `renderPromptTemplate()` wraps every non-empty project variable in `[[BEGIN_UNTRUSTED_<FIELD>]]` and `[[END_UNTRUSTED_<FIELD>]]` markers, redacts spoofed markers inside input values, and omits attachment URLs.
- **ZIP export bounds.** `src/features/downloads/zip-downloads.ts` caps exports at 80 entries, 10 MiB per file, and 50 MiB total archive bytes using streaming byte counting. It enforces a 15-second fetch timeout, re-validates `response.url` after redirects, and replaces dot-only or Windows reserved filenames with `rasid-export.zip`.
- **Serialized storage writes.** `src/shared/storage/extension-storage.ts` queues concurrent `ingestJobs`, `rememberJobsWithoutStats`, `mergeRecentJobs`, and `touchLastCheck` writes through `ingestQueue`, and `src/shared/storage/modules/runtime-storage.ts` queues `patchRuntimeState` and `setSignalRState` writes through `writeQueue`.
- **Redacted provider errors.** `AiProviderError` and `formatAiProviderError()` return categorized status and identifiers without logging API keys or prompt text. Direct provider fetches keep their 45-second `AbortController` timeout active through response body reads.

## Residual risks

These risks remain by design or because of browser platform constraints:

- Browser extension storage is not encrypted by Rasid.
- Direct AI provider mode exposes the user's API key to outbound browser requests inside side builds.
- Marketplace content scripts must read page DOM from supported hosts to extract project context and mount panels.
- Popup admin-message links allow `http:` as well as `https:` URLs in the banner anchor, though notification clicks still restrict URLs to allowlisted `https:` marketplace hosts.
- Marketplace HTML structure can change and break selectors until maintainers update the affected adapter.

Related docs:

- [Browser permissions and privacy](12-browser-permissions-and-privacy.md)
- [AI proposals and ChatGPT bridge](10-ai-proposals-and-chatgpt-bridge.md)
