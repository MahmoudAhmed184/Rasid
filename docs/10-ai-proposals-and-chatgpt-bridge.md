# AI proposals and ChatGPT bridge

Standard Rasid builds use the ChatGPT bridge. Direct AI provider mode is compiled and enabled only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true`. This reference reflects commit `c6bc9ec` on 2026-12-22.

## Prompt templates

Prompt templates live in the `prompts` key and are managed by these modules.

- `src/features/proposals/prompt-repository.ts`
- `src/features/proposals/proposal-template-catalog.ts`
- `src/features/proposals/prompt-template-registry.ts`

`DEFAULT_PROMPTS` and `DEFAULT_AI_SYSTEM_PROMPT` are defined in `src/shared/storage/schema.ts`. `ProposalTemplateCatalog.resolve()` falls back to `DEFAULT_PROMPTS` if storage is empty, and falls back to `default_proposal` if the requested `templateId` is missing.

## Prompt variables

`AI_PROMPT_VARIABLES` in `src/entities/ai/prompt.ts` defines 18 placeholders.

- `title`
- `description`
- `url`
- `tags`
- `client_name`
- `client_type`
- `budget`
- `duration`
- `publish_date`
- `project_id`
- `project_status`
- `category`
- `hiring_rate`
- `open_projects`
- `underway_projects`
- `client_joined`
- `communications`
- `attachments`

`renderPromptTemplate()` keeps `system` instructions separate from `user` text. Before wrapping each non-empty field with `[[BEGIN_UNTRUSTED_<FIELD>]]` and `[[END_UNTRUSTED_<FIELD>]]`, it replaces any matching delimiter markers inside the raw value with `[redacted-marker]`. Placeholder interpolation checks `Object.hasOwn()` and replaces unknown placeholders with `""`.

## Direct AI provider mode

Direct AI provider mode runs only when `WXT_ENABLE_UNSAFE_DIRECT_AI === "true"` and `settings.aiExecutionMode === "direct"`. Normal builds normalize `direct` back to `"bridge"`.

These prerequisites must be met before a provider call runs.

- Non-empty `settings.aiApiKey` loaded from `browser.storage.session`.
- Non-empty `settings.aiModel`.
- Supported `settings.aiProvider` (`openai`, `gemini`, or `claude`).
- Granted optional host permission for the selected provider origin.

The provider adapters in `src/entities/ai/providers/` call these HTTPS endpoints.

| Provider | Endpoint                                                                               | Key header                       | Adapter behavior                                                                                                                                                          |
| -------- | -------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI   | `POST https://api.openai.com/v1/responses`                                             | `authorization: Bearer <apiKey>` | Extracts `output_text`, `output`, or `choices` text parts.                                                                                                                |
| Gemini   | `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` | `x-goog-api-key: <apiKey>`       | Skips `thought: true` parts, reports `promptFeedback.blockReason` on empty candidates, and blocks `BLOCKLIST`, `PROHIBITED_CONTENT`, `SAFETY`, and `SPII` finish reasons. |
| Claude   | `POST https://api.anthropic.com/v1/messages`                                           | `x-api-key: <apiKey>`            | Sends `anthropic-version: 2023-06-01` and `anthropic-dangerous-direct-browser-access: true`. Defaults `max_tokens` to `1024` if unset.                                    |

`generateDirectProposal()` sends these defaults.

- `maxOutputTokens: 900`
- `temperature: 0.4`
- Request timeout is `45000` ms through `fetchJsonWithTimeout()`. The abort timer stays active while reading the response body.

`AiProviderError` classifies failures into `authentication`, `empty_output`, `network`, `provider`, `rate_limit`, `safety`, `server`, and `timeout`.

## ChatGPT bridge

Standard builds always invoke `generateBridgeProposal()`, which formats trusted instructions, the system prompt, and user project data capped at `20000` characters.

1. The caller invokes `requestOpenChatBridgePrompt(prompt, chatUrl)`.
2. The background handler normalizes `chatUrl` to `https://chatgpt.com/` or `https://chat.openai.com/` and verifies or requests optional host permission.
3. `resolveChatBridgeTab()` focuses an existing tab on the target host or a permitted alternate ChatGPT host. If none exists, it creates a tab and waits up to `10000` ms.
4. `proposalRepository.setPendingBridgePrompt()` stores the prompt in `browser.storage.local` under `pendingChatGptPrompt` with a 5-minute TTL and the target hostname.
5. `monitorBridgeTabNavigation()` watches tab updates for up to `30000` ms to reinject after redirects or reloads while the prompt remains pending.
6. The background worker injects `/chatgpt-bridge.js` via `browser.scripting.executeScript()`. If injection fails, it stops the monitor and clears the pending prompt.
7. `initChatgptBridge()` in `src/app/chatgpt-bridge/index.ts` tracks state on `window.__rasidChatgptBridgeState__`. It ignores storage updates while `document.visibilityState === "hidden"`. If the input is missing, it waits `1000` ms initially (`500` ms on storage updates) and polls up to `25000` ms.
8. Once found, it inserts the prompt using `execCommand("insertText")` or a DOM fallback, dispatches input events, and clears the matching record by ID. It then runs a `2500` ms hydration watcher every `200` ms to restore wiped text unless the user edits, submits, or clicks send.

The ChatGPT bridge never calls an AI API directly and never submits the ChatGPT form.

Bridge open and injection errors return `permission-denied`, `unsupported`, `tab-open-failed`, or `injection-failed`.

## API key storage

Direct AI provider mode stores API keys in `browser.storage.session` under `aiApiKeySecret`.

- Persistent `settings.aiApiKey` is always sanitized to `""`.
- Legacy persistent keys migrate to `browser.storage.session` on settings reads or `ensureDefaults()`.
- `restrictBrowserSessionStorageToTrustedContexts()` attempts to set session access level to `TRUSTED_CONTEXTS`.
- Backup exports omit `aiApiKeySecret`, and backup imports clear it when `aiSecrets` is provided.
- Rasid does not encrypt the value before writing to `browser.storage.session`.

## Privacy notes

Direct AI provider mode sends rendered prompt content directly to the selected provider endpoint. Prompt content may include project title, description, URL, tags, client metadata, budget, duration, status, category, communications, and attachment names.

The ChatGPT bridge stores prompt content in `browser.storage.local` for at most 5 minutes. The injected script then inserts that prompt into the open ChatGPT tab for manual review.

## Related documents

- [Privacy and security model](17-privacy-and-security-model.md)
- [AI provider maintenance](19-ai-provider-maintenance.md)
- [Proposals feature source reference](reference/source/features-proposals.md)
