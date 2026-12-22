# Proposals, backup, and settings source reference

This reference describes `src/features/proposals`, `src/features/backup`, and `src/features/settings` at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22. These modules run in the background service worker, the dashboard pages, and the marketplace content scripts.

## Proposal generation

### `src/features/proposals/generate-proposal.ts`

This module chooses the ChatGPT bridge or direct AI provider mode from the stored settings.

| Function                                      | Summary                                                            | Inputs                                                                                    | Outputs                    | Side effects, errors, and security                                                                                                                                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `generateProposal(deps, templateId, context)` | Resolves the settings and template, then dispatches generation.    | Settings storage, template catalog, optional providers or `loadProviders`, ID, AI context | `GenerateProposalResponse` | Reads settings and prompts. Returns an error for an unknown template. Falls back to the ChatGPT bridge if `aiExecutionMode` is not `'direct'` or `WXT_ENABLE_UNSAFE_DIRECT_AI` is not `'true'`. Returns an error if the provider host permission is missing. |
| `createProposalGenerator(deps)`               | Wraps `generateProposal()` in an object that exposes `generate()`. | Generator dependencies                                                                    | `ProposalGenerator`        | No side effects occur until `generate()` runs.                                                                                                                                                                                                               |

The `generateProposal()` function dynamically imports `ai-provider-host-permissions.ts` and `generate-direct-proposal.ts` only when direct AI provider mode is active.

### `src/features/proposals/generate-bridge-proposal.ts`

This module renders a prompt for the ChatGPT bridge. It sets `MAX_BRIDGE_PROMPT_LENGTH` to `20_000`.

| Function                        | Summary                           | Inputs                                                   | Outputs                           | Side effects, errors, and security                                                                                                                                   |
| ------------------------------- | --------------------------------- | -------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generateBridgeProposal(input)` | Builds a ChatGPT bridge response. | Settings with `aiChatUrl`, resolved template, AI context | Bridge `GenerateProposalResponse` | Normalizes `aiChatUrl` with `normalizeAiChatUrl()`. Joins the Arabic trusted-instruction header, system prompt, and user prompt, then slices to `20_000` characters. |

### `src/features/proposals/generate-direct-proposal.ts`

This module invokes the selected provider adapter for direct AI provider mode. It defines two constants:

- `DEFAULT_DIRECT_PROPOSAL_MAX_OUTPUT_TOKENS` is `900`.
- `DEFAULT_DIRECT_PROPOSAL_TEMPERATURE` is `0.4`.

| Function                              | Summary                                                                       | Inputs                                 | Outputs                                    | Side effects, errors, and security                                                                                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generateDirectProposal(deps, input)` | Validates the API key, model, and provider, then calls `provider.generate()`. | Providers, settings, template, context | Direct or error `GenerateProposalResponse` | Requires a non-empty `aiApiKey` and `aiModel`. Uses `createAiProviderRegistry()` if `deps.providers` is omitted. Formats thrown errors with `formatAiProviderError()`. |

### `src/features/proposals/ai-provider-host-permissions.ts`

This module re-exports optional host permission helpers from `src/shared/browser/permissions.ts`. It defines no functions of its own. The module exports these symbols:

- `AI_PROVIDER_HOST_PERMISSIONS`
- `getAiProviderHostPermission`
- `getChatBridgeHostPermission`
- `hasAiProviderHostPermission`
- `hasChatBridgePermission`
- `isUnsafeDirectAiEnabled`
- `requestAiProviderHostPermission`
- `requestChatBridgePermission`

See [Shared browser and storage source reference](shared-browser-storage.md) for the implementation details of each helper.

## Prompt templates

### `src/features/proposals/prompt-template-registry.ts`

This module converts an `AiRequestContext` object into separate trusted system text and untrusted user text.

| Function                                  | Summary                                                    | Inputs                          | Outputs              | Side effects, errors, and security                                                                          |
| ----------------------------------------- | ---------------------------------------------------------- | ------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------- |
| `cleanText(value)`                        | Normalizes unknown values into trimmed strings.            | Unknown value                   | String               | Returns an empty string for non-string inputs.                                                              |
| `sanitizeUntrustedDelimiters(value)`      | Replaces injected untrusted-section marker tokens.         | String                          | String               | Replaces `[[BEGIN_UNTRUSTED_...]]` and `[[END_UNTRUSTED_...]]` case-insensitively with `[redacted-marker]`. |
| `wrapUntrustedField(field, value)`        | Wraps marketplace text in untrusted delimiters.            | Prompt variable name and string | String               | Returns an empty string if `value` is empty. Calls `sanitizeUntrustedDelimiters()` before wrapping.         |
| `joinTags(tags)`                          | Converts tag strings or string arrays into one string.     | String, string array, or none   | String               | Trims entries, drops empty entries, and joins with `, `.                                                    |
| `joinAttachments(attachments)`            | Formats attachment names for display in prompts.           | Attachment array or none        | String               | Uses attachment names only and omits URLs. Substitutes `مرفق <index>` when a name is empty.                 |
| `interpolate(template, values)`           | Replaces `{variable}` placeholders in a template string.   | Template and value map          | String               | Uses `Object.hasOwn()` on lowercase keys. Unknown placeholders become empty strings.                        |
| `buildPromptVariables(context)`           | Builds the wrapped map of 18 prompt variables.             | `AiRequestContext`              | Variable map         | Wraps every marketplace field as untrusted.                                                                 |
| `renderPromptTemplate(template, context)` | Produces a `NormalizedAiPrompt` with isolated system text. | Template record and AI context  | `NormalizedAiPrompt` | Keeps `system` separate from interpolated `user` text and returns the wrapped `variables` map.              |

### `src/features/proposals/proposal-template-catalog.ts`

This module resolves a stored prompt template ID into a `ResolvedProposalTemplate`.

| Function                                               | Summary                                                       | Inputs                    | Outputs                   | Side effects, errors, and security                             |
| ------------------------------------------------------ | ------------------------------------------------------------- | ------------------------- | ------------------------- | -------------------------------------------------------------- |
| `resolvePromptTemplate(templates, templateId)`         | Selects the matching template or `default_proposal`.          | Template list and ID      | Prompt or `null`          | Pure lookup with no side effects.                              |
| `toPromptTemplateRecord(template, sharedSystemPrompt)` | Converts a stored prompt into a `PromptTemplateRecord`.       | Prompt and system prompt  | `PromptTemplateRecord`    | Omits `system` when `sharedSystemPrompt` is empty.             |
| `createProposalTemplateCatalog(storage)`               | Creates a `ProposalTemplateCatalog` backed by `getPrompts()`. | Storage with `getPrompts` | `ProposalTemplateCatalog` | Falls back to `DEFAULT_PROMPTS` when stored prompts are empty. |

### `src/features/proposals/prompt-repository.ts`

This module provides create, read, update, and delete access to prompt templates in extension storage.

| Function                          | Summary                             | Inputs             | Outputs            | Side effects, errors, and security                                                      |
| --------------------------------- | ----------------------------------- | ------------------ | ------------------ | --------------------------------------------------------------------------------------- |
| `clonePrompt(prompt)`             | Returns a shallow copy of a prompt. | `PromptTemplate`   | `PromptTemplate`   | Prevents shared mutable references.                                                     |
| `createPromptRepository(storage)` | Creates a prompt repository.        | `ExtensionStorage` | `PromptRepository` | Reads and writes `prompts`. Generates IDs with `crypto.randomUUID()` for new templates. |

The repository exposes these methods:

- `list()`
- `getById(id)`
- `save(draft)`
- `remove(id)`

### `src/features/proposals/proposal-repository.ts`

This module manages the quick proposal template, the pending ChatGPT bridge prompt, and queued platform autofill drafts.

| Function                                    | Summary                                                                         | Inputs                              | Outputs              | Side effects, errors, and security                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `createProposalRepository(storage, client)` | Creates a repository over extension storage and `createProposalStateStorage()`. | `ExtensionStorage`, `StorageClient` | `ProposalRepository` | Registers `browser.storage.onChanged` listeners limited to the `local` namespace for pending bridge prompts and autofill keys. |

The repository exposes these methods:

- `getQuickTemplate()`
- `setQuickTemplate(template)`
- `getPendingBridgePrompt()`
- `setPendingBridgePrompt(prompt, chatUrl?)`
- `clearPendingBridgePrompt(id?)`
- `onPendingBridgePromptChanged(listener)`
- `getQueuedAutofill(platformId)`
- `queueAutofill(draft)`
- `clearQueuedAutofill(platformId)`
- `onQueuedAutofillChanged(platformId, listener)`

### `src/features/proposals/proposal-contract.ts`

This module defines the runtime proposal request and response types. It defines no functions. The module exports these types:

- `GenerateProposalRequest`
- `GenerateProposalResponse`, a union of error, direct mode, and bridge mode payloads

### `src/features/proposals/prompt-types.ts`

This module defines `PromptTemplateRecord` and re-exports `NormalizedAiPrompt` from `src/entities/ai/prompt.ts`. It defines no functions.

### `src/features/proposals/prompt-variables.ts`

This module re-exports `AI_PROMPT_VARIABLES` and `AiPromptVariable` from `src/entities/ai/prompt.ts`. It defines no functions.

## Backup

### `src/features/backup/repository.ts`

This module exports and imports normalized snapshots of extension storage. It defines these constants:

- `BACKUP_KEYS` contains `SNAPSHOT_KEYS`, `STORAGE_FIELDS.language`, and `PROPOSAL_STATE_KEYS`.
- `BACKUP_SCHEMA_VERSION` is `1`.
- `BACKUP_CONTENT_KEYS` matches `BACKUP_KEYS`.

| Function                                     | Summary                                                    | Inputs                                      | Outputs            | Side effects, errors, and security                                                                                                                                                                                                                  |
| -------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hasRecognizedBackupContent(snapshot)`       | Checks whether the object has at least one recognized key. | Record object                               | Boolean            | Uses `Object.prototype.hasOwnProperty.call()`. Rejects unrelated JSON objects.                                                                                                                                                                      |
| `assertSupportedBackup(snapshot)`            | Validates `schemaVersion` and recognized keys.             | Record object                               | Void or throws     | Accepts missing `schemaVersion`, `1`, or `'1'`. Throws on any other version or missing recognized content.                                                                                                                                          |
| `createBackupRepository(client, aiSecrets?)` | Creates a `BackupRepository`.                              | `StorageClient` and optional secret clearer | `BackupRepository` | Export normalizes state, preserves valid `'ar'` or `'en'` language, and omits `pendingChatGptPrompt`. Import drops `runtime`, removes stale proposal keys, writes language to both `language` and `settings.language`, and calls `clearAiApiKey()`. |

The repository exposes these methods:

- `exportAll()`
- `importAll(snapshot)`

## Settings

### `src/features/settings/repository.ts`

This module wraps settings and language methods on `ExtensionStorage`.

| Function                            | Summary                         | Inputs             | Outputs              | Side effects, errors, and security                                                        |
| ----------------------------------- | ------------------------------- | ------------------ | -------------------- | ----------------------------------------------------------------------------------------- |
| `createSettingsRepository(storage)` | Creates a `SettingsRepository`. | `ExtensionStorage` | `SettingsRepository` | Delegates `get()`, `save()`, `update()`, `getLanguage()`, and `setLanguage()` to storage. |

## Related documentation

- [AI proposals and ChatGPT bridge](../../10-ai-proposals-and-chatgpt-bridge.md)
- [Storage and state](../../06-storage-and-state.md)
- [Shared browser and storage source reference](shared-browser-storage.md)
