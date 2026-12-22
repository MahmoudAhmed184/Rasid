# Runtime messaging

This reference documents background and offscreen runtime message contracts, sender checks, payload limits, and error responses as of 2026-12-22 at commit `c6bc9ec`.

## Background messages

`src/app/background/background-messages.ts` defines 10 typed actions in `BackgroundMessageRequestMap`.

| Action                 | Request fields               | Response data                  | Allowed sender                      |
| ---------------------- | ---------------------------- | ------------------------------ | ----------------------------------- |
| `checkNow`             | `action` only                | `JobBatchResult`               | Extension pages only                |
| `testNotification`     | `action` only                | `{ success: true }`            | Extension pages only                |
| `testSound`            | `action` only                | `{ success: true }`            | Extension pages only                |
| `updateAlarm`          | Optional finite `interval`   | `{ success: true }`            | Extension pages only                |
| `reconnectSignalR`     | `action` only                | `{ success: true }`            | Extension pages only                |
| `disconnectSignalR`    | `action` only                | `{ success: true }`            | Extension pages only                |
| `debugFetch`           | `action` only                | `{ success, length?, error? }` | Extension pages only                |
| `generateProposal`     | `templateId`, `context`      | `GenerateProposalResponse`     | Extension pages and content scripts |
| `openChatBridgePrompt` | `prompt`, optional `chatUrl` | `OpenChatBridgePromptResponse` | Extension pages and content scripts |
| `downloadZip`          | `filename`, `files`          | `ZipDownloadResult`            | Extension pages and content scripts |

Responses use a discriminated envelope containing `ok: true`, `action`, and `data`, or `ok: false`, `action`, and `error`. Both request payloads and responses are validated at runtime.

## Background sender authorization

`registerBackgroundRuntimeMessageBus()` in `src/app/background/background-message-bus.ts` checks messages in this order.

1. Ignores offscreen protocol envelopes synchronously so the background worker does not intercept its own RPC requests.
2. Looks up `message.action` in `BACKGROUND_ACTIONS` and ignores unknown actions.
3. Classifies `sender` as `extension`, `content`, or `untrusted`.
4. Rejects unauthorized senders with `{ ok: false, action, error: "Untrusted message sender." }`.
5. Validates the request payload and rejects invalid payloads with `{ ok: false, action, error: "Invalid message payload." }`.
6. Calls `ensureReady("message:<action>")`, invokes the handler, and returns the transport envelope.

Sender classification enforces these rules.

- If `sender.id` is present and does not match `browser.runtime.id`, the sender is `untrusted`.
- If `sender.url` is absent, the sender is `untrusted` when `sender.tab` exists, and `extension` otherwise.
- If `sender.url` starts with `browser.runtime.getURL("")`, the sender is `extension`.
- If `sender.url` uses `https:` and matches `TRUSTED_CONTENT_SCRIPT_HOSTS` (or a subdomain via `isAllowedPlatformHostname()`), the sender is `content`.
- All other senders are `untrusted`.

Trusted content script hosts are `chat.openai.com`, `chatgpt.com`, `khamsat.com`, `mostaql.com`, and `nafezly.com`. `CONTENT_SCRIPT_ALLOWED_ACTIONS` restricts content scripts to `generateProposal`, `openChatBridgePrompt`, and `downloadZip`.

## Payload validation limits

Validators in `src/app/background/background-messages.ts` enforce these bounds.

For `generateProposal`, these limits apply.

- `templateId` must be 1 to 120 characters.
- `context.title` must be 1 to 300 characters, and `context.description` must be 1 to 8,000 characters.
- Optional string fields (`budget`, `duration`, `clientName`, `clientType`, `category`, `publishDate`, `projectId`, `projectStatus`, `hiringRate`, `openProjects`, `underwayProjects`, `clientJoined`, and `communications`) allow up to 1,000 characters.
- `context.url` and attachment URLs allow up to 2,048 characters and must use `https:` on `khamsat.com`, `mostaql.com`, or `nafezly.com` (or their subdomains).
- `context.tags` accepts a string up to 1,000 characters or an array of up to 30 strings up to 1,000 characters each.
- `context.attachments` accepts up to 10 items, each with a `name` of 1 to 200 characters and a valid `url`.

For `openChatBridgePrompt`, these limits apply.

- `prompt` must be 1 to 20,000 characters.
- Optional `chatUrl` must already equal `normalizeAiChatUrl(chatUrl)`.
- Success responses return `tabId`, `tabStatus` (`"created"` or `"focused"`), and `injected: true`.
- Failure responses return `reason` as `"permission-denied"`, `"unsupported"`, `"tab-open-failed"`, or `"injection-failed"`, plus an optional `error` string.

For `downloadZip`, these limits apply.

- `filename` must be a non-empty string.
- `files` must contain at most 80 items.
- Each entry must have a string `name` and at least one of string `content` or string `url`.

## Offscreen messages

`src/features/offscreen/manager.ts` defines 5 task types over the `rasid:offscreen` channel.

| Task                            | Payload                      | Result                                       |
| ------------------------------- | ---------------------------- | -------------------------------------------- |
| `audio.play-notification`       | Empty object `{}`            | `{ success: true }`                          |
| `downloads.create-zip-url`      | `filename`, up to 80 `files` | `{ success, filename?, objectUrl?, error? }` |
| `downloads.revoke-object-url`   | Non-empty `objectUrl`        | `{ success: true }`                          |
| `monitoring.parse-listing-html` | `platformId`, string `html`  | `JobRecord[]`                                |
| `monitoring.parse-project-html` | `platformId`, string `html`  | `Partial<JobRecord> \| null`                 |

Every envelope contains `channel: "rasid:offscreen"`, `source: "background"`, a non-empty `requestId`, `task`, and `payload`. Chrome sends envelopes via `browser.runtime.sendMessage()`. Firefox local mode invokes registered handlers in memory without IPC.

`isTrustedOffscreenSender()` in `src/app/offscreen/bootstrap-offscreen.ts` accepts an envelope only when `sender.id` (if present) matches `browser.runtime.id` and `sender.tab === undefined`.

## Error behavior

The bus and callers handle messaging errors deterministically.

| Failure                     | Behavior                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------- |
| Unknown background action   | Message bus returns `undefined` and ignores the message.                                |
| Untrusted background sender | Returns `{ ok: false, action, error: "Untrusted message sender." }`.                    |
| Invalid background payload  | Returns `{ ok: false, action, error: "Invalid message payload." }`.                     |
| Invalid background response | Caller throws `Invalid background response for <action>.`                               |
| Untrusted offscreen sender  | Returns `{ ok: false, task, requestId, error: "Untrusted offscreen message sender." }`. |
| Invalid offscreen response  | Caller throws `Invalid offscreen response for <task>.`                                  |
| Thrown handler error        | Returns `{ ok: false, ..., error: message }`.                                           |

## Related documents

- [Background app source reference](reference/source/app-background.md)
- [Realtime, notifications, and downloads source reference](reference/source/features-realtime-notifications-downloads.md)
