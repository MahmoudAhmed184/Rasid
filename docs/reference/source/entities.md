# Source reference: entities

This snapshot reflects commit `c6bc9ec` and package version `1.3.1` as of `2026-12-22`.

All modules in this document hold domain types, constants, and pure helpers shared across background, UI, content scripts, features, storage, and tests.

## AI entities

### `src/entities/ai/model.ts`

This module defines `AiProviderId` as `'openai' | 'gemini' | 'claude'`. It also defines `AiRequestContext` with required fields `title` and `description`. Optional fields are `budget`, `duration`, `clientName`, `clientType`, `url`, `category`, `tags`, `publishDate`, `projectId`, `projectStatus`, `hiringRate`, `openProjects`, `underwayProjects`, `clientJoined`, `communications`, and `attachments`.

### `src/entities/ai/prompt.ts`

This module defines `AI_PROMPT_VARIABLES` (18 variable names matching prompt substitution fields), `AiPromptVariable`, and `NormalizedAiPrompt` (`system`, `user`, and `variables`).

### `src/entities/ai/chat-url.ts`

This module validates and normalizes ChatGPT bridge URLs.

This module defines these constants.

- `DEFAULT_AI_CHAT_URL = 'https://chatgpt.com/'`.
- `AI_CHAT_HOSTS = ['chatgpt.com', 'chat.openai.com']`.

| Function                        | Purpose                                               | Inputs     | Outputs    | Side effects, errors, and security                                                                |
| ------------------------------- | ----------------------------------------------------- | ---------- | ---------- | ------------------------------------------------------------------------------------------------- |
| `isAllowedAiChatHost(hostname)` | Checks exact lowercase match against `AI_CHAT_HOSTS`. | hostname   | boolean    | Disallows subdomains and unrelated hosts.                                                         |
| `normalizeAiChatUrl(value)`     | Normalizes a ChatGPT bridge URL.                      | unknown    | URL string | Prepends `https://` for bare allowed host inputs, requires `https:`, strips credentials and hash. |
| `getAiChatTargetHost(chatUrl)`  | Returns the normalized lowercase target hostname.     | URL string | hostname   | Falls back to `chatgpt.com` on parse errors.                                                      |

### `src/entities/ai/provider-adapter.ts`

This module defines direct AI provider adapter contracts, `AiProviderError`, and error formatting.

This module exports `FetchLike`, `AiProviderRequest`, `AiProviderResponse`, `AiProviderErrorCategory`, `AiProviderErrorOptions`, `AiProviderError`, `AiProviderAdapter`, `getDefaultFetch`, and `formatAiProviderError`. The `AiProviderErrorCategory` union allows `'authentication'`, `'empty_output'`, `'network'`, `'provider'`, `'rate_limit'`, `'safety'`, `'server'`, and `'timeout'`.

| Function or class              | Purpose                                                         | Inputs                   | Outputs        | Side effects, errors, and security                                 |
| ------------------------------ | --------------------------------------------------------------- | ------------------------ | -------------- | ------------------------------------------------------------------ |
| `AiProviderError`              | Stores sanitized provider error metadata without keys or input. | `AiProviderErrorOptions` | error instance | Captures `provider`, `category`, `message`, `status`, `code`, IDs. |
| `getDefaultFetch()`            | Returns `fetch.bind(globalThis)`.                               | none                     | `FetchLike`    | Throws if global `fetch` is unavailable.                           |
| `formatAiProviderError(error)` | Formats errors with HTTP status, code, retry, and request ID.   | unknown error            | string         | Excludes API keys and prompts.                                     |

### `src/entities/ai/provider-registry.ts`

Normal builds do not import this module. The background proposal generator imports it lazily only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.

| Function                                                  | Purpose                                               | Inputs                        | Outputs                     | Side effects, errors, and security                 |
| --------------------------------------------------------- | ----------------------------------------------------- | ----------------------------- | --------------------------- | -------------------------------------------------- |
| `createAiProviderRegistry(fetchImpl = getDefaultFetch())` | Creates OpenAI, Gemini, and Claude adapter instances. | optional fetch implementation | record keyed by provider ID | Performs no network calls until `generate()` runs. |

### `src/entities/ai/providers/shared.ts`

This module contains shared HTTP timeouts, body-read abort handling, error classification, and provider output extractors.

This module defines these constants.

- `DEFAULT_PROVIDER_REQUEST_TIMEOUT_MS = 45_000`.
- `GEMINI_SAFETY_FINISH_REASONS` contains `'BLOCKLIST'`, `'PROHIBITED_CONTENT'`, `'SAFETY'`, and `'SPII'`.

| Function                                                            | Purpose                                                                | Inputs                                  | Outputs             | Side effects, errors, and security                                                                       |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| `isObject(value)`                                                   | Checks for a non-null object.                                          | unknown                                 | type guard          | Internal helper.                                                                                         |
| `withoutUndefined(value)`                                           | Removes properties whose value is `undefined`.                         | object                                  | filtered object     | Keeps request bodies and error options compact.                                                          |
| `parseResponsePayload(response)`                                    | Reads `response.text()` and parses JSON when valid.                    | `Response`                              | unknown             | Consumes response body and returns raw text when JSON parsing fails.                                     |
| `extractErrorMessage(payload)`                                      | Reads provider error messages from known object fields or raw strings. | unknown payload                         | string or `null`    | Checks `message`, `error`, `error.message`, and `details.message`.                                       |
| `extractErrorCode(payload)`                                         | Reads error code, type, or status metadata.                            | unknown payload                         | string or undefined | Checks `code`, `error.code`, `error.type`, and `error.status`.                                           |
| `classifyStatus(status)`                                            | Maps HTTP status to `AiProviderErrorCategory`.                         | status number                           | category            | Maps `401` and `403` to `authentication`, `429` to `rate_limit`, `5xx` to `server`, else `provider`.     |
| `getHeader(response, names)`                                        | Returns the first present header value.                                | response, header names                  | string or undefined | Reads `retry-after` and request ID headers (`request-id`, `x-request-id`, provider-specific ID headers). |
| `fetchWithTimeout(provider, fetchImpl, input, init, timeoutMs)`     | Runs `fetchImpl` with an `AbortController` timeout.                    | provider, fetch, request, init, timeout | `Promise<Response>` | Clears timer once headers arrive. Throws `timeout` or `network` `AiProviderError`.                       |
| `fetchJsonWithTimeout(provider, fetchImpl, input, init, timeoutMs)` | Runs `fetchImpl` and `parseJsonResponse()` under one abort timeout.    | provider, fetch, request, init, timeout | `Promise<unknown>`  | Keeps timeout active while reading the response body. Clears timer in `finally`.                         |
| `parseJsonResponse(provider, response)`                             | Reads and parses the response body and throws on non-OK HTTP status.   | provider, `Response`                    | `Promise<unknown>`  | Maps `AbortError` during body read to `timeout` and other read failures to `network`.                    |
| `collectTextParts(value)`                                           | Recursively extracts non-empty text strings and deduplicates them.     | unknown                                 | string array        | Skips objects where `value.thought === true`.                                                            |
| `extractOpenAiOutput(payload)`                                      | Extracts text from OpenAI `output_text`, `output`, or `choices`.       | unknown payload                         | string              | Joins extracted parts with newlines.                                                                     |
| `extractGeminiOutput(payload)`                                      | Extracts text from Gemini `candidates` content parts.                  | unknown payload                         | string              | Throws `safety` `AiProviderError` on `promptFeedback.blockReason` or `GEMINI_SAFETY_FINISH_REASONS`.     |
| `extractClaudeOutput(payload)`                                      | Extracts text from Claude `content`.                                   | unknown payload                         | string              | Uses `collectTextParts()` joined with newlines.                                                          |
| `ensureOutput(provider, output)`                                    | Trims output and throws `empty_output` when blank.                     | provider, output string                 | trimmed string      | Rejects blank responses.                                                                                 |

### Provider adapters

All three adapters call `fetchJsonWithTimeout()`, extract output text, call `ensureOutput()`, and return `{ output, raw }`.

| File                                  | Export                  | Endpoint and headers                                                                                                                                                                      |
| ------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/entities/ai/providers/openai.ts` | `createOpenAiAdapter()` | `POST https://api.openai.com/v1/responses` with `authorization: Bearer <key>` and JSON fields `model`, `instructions`, `input`, `temperature`, `max_output_tokens`, `metadata`.           |
| `src/entities/ai/providers/gemini.ts` | `createGeminiAdapter()` | `POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` with `x-goog-api-key` and `systemInstruction`, `contents`, `generationConfig`.                     |
| `src/entities/ai/providers/claude.ts` | `createClaudeAdapter()` | `POST https://api.anthropic.com/v1/messages` with `x-api-key`, `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true`, and `max_tokens` defaulting to `1024`. |

## Job entities

### `src/entities/job/model.ts`

This module defines `JobCategory`, `ProjectAttachment`, `JobRecord`, and `TrackedProject`. `JobRecord` includes `postedAt`, `lastInteractionAt`, `bidsText`, `clientName`, `clientType`, `tags`, and `attachments`.

### `src/entities/job/identity.ts`

This module computes and parses qualified `platform:id` storage keys. `createTrackedProjectKey()` is an internal helper and is not exported.

| Function                                   | Purpose                                                       | Inputs                    | Outputs                        | Side effects, errors, and security                  |
| ------------------------------------------ | ------------------------------------------------------------- | ------------------------- | ------------------------------ | --------------------------------------------------- |
| `resolveJobPlatformId(job)`                | Resolves a job platform ID from `platformId` or `url`.        | `platformId` and `url`    | `PlatformId`                   | Delegates to `resolvePlatformId()`.                 |
| `getJobRecordKey(job)`                     | Builds `<platformId>:<id>` for job deduplication.             | `id`, `platformId`, `url` | string                         | Pure helper.                                        |
| `resolveTrackedProjectPlatformId(project)` | Resolves a tracked project platform ID from field or URL.     | `platformId` and `url`    | `PlatformId`                   | Delegates to `resolvePlatformId()`.                 |
| `getTrackedProjectKey(project)`            | Builds `<platformId>:<id>` for a tracked project with an ID.  | project with `id`         | string                         | Pure helper.                                        |
| `parseQualifiedProjectKey(key)`            | Splits `<platformId>:<id>` and validates the platform prefix. | string                    | `{ platformId, id }` or `null` | Rejects missing separators or unknown platform IDs. |

## Platform entities

### `src/entities/platform/model.ts`

This module defines supported platform identifiers, display names, URL normalization, and `PlatformAutofillDraft`.

This module defines these constants.

- `PLATFORM_IDS = ['mostaql', 'khamsat', 'nafezly']`.
- `PLATFORM_DISPLAY_NAMES` maps `mostaql` to `'مستقل'`, `khamsat` to `'خمسات'`, and `nafezly` to `'نفذلي'`.
- Internal `PLATFORM_HOSTS` lists `mostaql.com`, `khamsat.com`, and `nafezly.com`.

| Function                                | Purpose                                                          | Inputs                    | Outputs                | Side effects, errors, and security                               |
| --------------------------------------- | ---------------------------------------------------------------- | ------------------------- | ---------------------- | ---------------------------------------------------------------- |
| `isPlatformId(value)`                   | Checks membership in `PLATFORM_IDS`.                             | unknown                   | type guard             | Accepts only `mostaql`, `khamsat`, and `nafezly`.                |
| `normalizeSupportedPlatformUrl(url)`    | Validates an `https:` URL on a supported host and strips extras. | optional URL string       | URL string or `null`   | Strips credentials and hash. Rejects non-HTTPS or unknown hosts. |
| `inferSupportedPlatformIdFromUrl(url)`  | Infers `PlatformId` from an `https:` URL host.                   | optional URL string       | `PlatformId` or `null` | Uses `isAllowedPlatformHostname()`.                              |
| `inferPlatformIdFromUrl(url, fallback)` | Infers `PlatformId` with a caller-supplied fallback.             | optional URL, fallback ID | `PlatformId`           | Pure helper.                                                     |
| `resolvePlatformId(value, options)`     | Resolves `PlatformId` from a value, URL, or fallback.            | unknown, optional options | `PlatformId`           | Defaults fallback to `'mostaql'`.                                |
| `getPlatformDisplayName(platformId)`    | Looks up the Arabic display name for a platform.                 | `PlatformId`              | string                 | Pure lookup.                                                     |

### `src/entities/platform/url.ts`

This module defines `PlatformUrlOptions` and generic URL safety checks.

| Function                                            | Purpose                                                           | Inputs                              | Outputs              | Side effects, errors, and security                                        |
| --------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------- | -------------------- | ------------------------------------------------------------------------- |
| `isAllowedPlatformHostname(hostname, allowedHosts)` | Checks exact lowercase hostname or subdomain match.               | hostname, allowed hosts array       | boolean              | Matches `example.com` and `*.example.com`.                                |
| `resolvePlatformUrl(value, options)`                | Resolves a URL against `baseUrl` and checks protocol, host, path. | string, `URL`, or null, and options | URL string or `null` | Defaults `allowedProtocols` to `['https:']`. Strips credentials and hash. |

## Runtime entities

### `src/entities/runtime/model.ts`

This module defines SignalR backend state unions (`IdleSignalRState`, `ConnectingSignalRState`, `ConnectedSignalRState`, `PollingSignalRState`, `BackoffSignalRState`, `SuspendedSignalRState`), `MonitoringFetchFailure`, and `RuntimeState`.

| Function                        | Purpose                                                | Inputs         | Outputs    | Side effects, errors, and security |
| ------------------------------- | ------------------------------------------------------ | -------------- | ---------- | ---------------------------------- |
| `isSignalRLiveState(state)`     | Narrows to `'connecting'` or `'connected'` states.     | `SignalRState` | type guard | Pure helper.                       |
| `isSignalRFallbackState(state)` | Narrows to `'polling'`, `'backoff'`, or `'suspended'`. | `SignalRState` | type guard | Pure helper.                       |

### `src/entities/runtime/signalr.ts`

This module defines `DEFAULT_SIGNALR_URL = 'https://rasid.runasp.net/jobNotificationHub'` and `redactSignalRUrl(serverUrl)`. `redactSignalRUrl()` accepts only `https:` and `http:` URLs, strips credentials, query strings, and hashes, and falls back to `DEFAULT_SIGNALR_URL` on parse failure or unsupported schemes.

## Settings, monitoring, and prompt entities

### `src/entities/settings/model.ts`

This module defines `NotificationMode`, `AiExecutionMode`, `MonitoredPlatforms`, `SupportedMonitoringPlatformId`, and `ExtensionSettings` (including optional `language?: AppLanguage`).

This module defines these constants.

- `MIN_POLLING_INTERVAL = 1`.
- `MAX_POLLING_INTERVAL = 30`.
- Internal `DEFAULT_POLLING_INTERVAL = 1`.
- `SUPPORTED_MONITORING_PLATFORM_IDS = ['mostaql', 'khamsat', 'nafezly']`.
- `DEFAULT_MONITORED_PLATFORMS` sets all three platforms to `true`.

| Function                                            | Purpose                                               | Inputs                           | Outputs | Side effects, errors, and security                                                    |
| --------------------------------------------------- | ----------------------------------------------------- | -------------------------------- | ------- | ------------------------------------------------------------------------------------- |
| `clampPollingInterval(value, fallback)`             | Truncates finite numbers into `[1, 30]` minutes.      | unknown value, optional fallback | number  | Returns `fallback` for `null`, `undefined`, booleans, blank strings, and non-finites. |
| `isPlatformMonitoringEnabled(settings, platformId)` | Returns whether monitoring is enabled for a platform. | settings, `PlatformId`           | boolean | Returns `true` unless the platform flag is explicitly `false`.                        |

### `src/entities/monitoring/model.ts`

Defines `ExtensionStats` with `lastCheck`, `todayCount`, and `todayDate`.

### `src/entities/prompt/model.ts`

Defines `PromptTemplate` with `id`, `title`, and `content`.

These documents cover related proposal and storage details.

- [AI proposals and ChatGPT bridge](../../10-ai-proposals-and-chatgpt-bridge.md)
- [Storage and state](../../06-storage-and-state.md)
