# AI provider maintenance

Use these procedures to update or add direct AI providers and maintain the ChatGPT bridge as of 2026-12-22 (`v1.3.1`).

## Provider files

Provider adapters and helpers live in these files:

- `src/entities/ai/model.ts` (`AiProviderId`, `AiRequestContext`)
- `src/entities/ai/provider-adapter.ts` (`AiProviderAdapter`, `AiProviderError`, `formatAiProviderError`)
- `src/entities/ai/provider-registry.ts` (`createAiProviderRegistry`)
- `src/entities/ai/providers/shared.ts` (timeouts, response parsing, output extraction)
- `src/entities/ai/providers/openai.ts` (`POST https://api.openai.com/v1/responses`, extracts `output_text`, `output`, or `choices`)
- `src/entities/ai/providers/gemini.ts` (`POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, checks `promptFeedback.blockReason` and safety `finishReason`, skips `thought: true` parts)
- `src/entities/ai/providers/claude.ts` (`POST https://api.anthropic.com/v1/messages`, sends `anthropic-version: 2023-06-01` and `anthropic-dangerous-direct-browser-access: true`, defaults `max_tokens` to `1024`)

## Add or update a provider

1. Add or update the provider ID in `AiProviderId` (`src/entities/ai/model.ts`).
2. Implement the adapter under `src/entities/ai/providers/<provider>.ts` using `fetchJsonWithTimeout()` so the 45-second `AbortController` timeout stays active through `response.text()` body reads.
3. Register the adapter in `createAiProviderRegistry()` (`src/entities/ai/provider-registry.ts`).
4. Update `normalizeAiProvider()` in `src/shared/storage/modules/settings-storage.ts`.
5. Add the optional origin to `AI_PROVIDER_HOST_PERMISSIONS` in `src/shared/browser/permissions.ts` and `unsafeDirectAiHostPermissions` in `wxt.config.ts`.
6. Update `renderUnsafeDirectAiControls()` in `src/app/dashboard/settings.ts` if the provider is user-selectable.
7. Keep all direct provider controls, code paths, and host permissions gated behind `WXT_ENABLE_UNSAFE_DIRECT_AI=true`.
8. Update `PRIVACY.md`, [Browser permissions and privacy](12-browser-permissions-and-privacy.md), and [Store review notes](16-store-review-notes.md).
9. Add fixture and adapter tests under `tests/fixtures/ai/` and `tests/src/entities/ai/providers/`.
10. Run `npm run test:unit`, `npm run build`, and inspect generated manifests with `WXT_ENABLE_UNSAFE_DIRECT_AI` both unset and set to `true`.

## Enforce error handling rules

Return provider failures as `AiProviderError` with these fields:

- `provider`
- `category` (`authentication`, `empty_output`, `network`, `provider`, `rate_limit`, `safety`, `server`, or `timeout`)
- `message` (sanitized text with no API keys or prompt content)
- `status` (optional HTTP status)
- `code` (optional provider error or safety code)
- `requestId` (optional request identifier header)
- `retryAfter` (optional `retry-after` header)

Do not log raw prompts or API keys anywhere in adapters, callers, or error messages.

## Keep prompt safety controls intact

Preserve these behaviors in `src/features/proposals/prompt-template-registry.ts` and `src/features/proposals/generate-direct-proposal.ts`:

- Keep the shared system prompt separate from user variables.
- Wrap every non-empty variable in `[[BEGIN_UNTRUSTED_<FIELD>]]` and `[[END_UNTRUSTED_<FIELD>]]` and redact spoofed markers to `[redacted-marker]`.
- Omit attachment URLs from rendered prompt variables.
- Use `Object.hasOwn()` when interpolating `{variable}` tokens.
- Keep direct proposal defaults at `DEFAULT_DIRECT_PROPOSAL_MAX_OUTPUT_TOKENS = 900` and `DEFAULT_DIRECT_PROPOSAL_TEMPERATURE = 0.4` unless deliberately changed.
- Keep ChatGPT bridge submission manual.

## Update ChatGPT bridge hosts

Allowed ChatGPT bridge hosts are defined in `src/entities/ai/chat-url.ts` (`AI_CHAT_HOSTS`: `chatgpt.com` and `chat.openai.com`). When changing bridge hosts:

1. Update `AI_CHAT_HOSTS` in `src/entities/ai/chat-url.ts`.
2. Update `chatBridgeHostPermissions` in `wxt.config.ts` (which populates `optional_host_permissions` on both browsers and `optional_permissions` on Firefox).
3. Update `TRUSTED_CONTENT_SCRIPT_HOSTS` in `src/app/background/background-message-bus.ts`.
4. Update `entrypoints/chatgpt-bridge.ts` and `src/app/chatgpt-bridge/`.
5. Update `openChatBridgePrompt` and `isTabReady()` in `src/app/background/background-runtime-handlers.ts`.
6. Update validation tests under `tests/src/entities/ai/chat-url.test.ts` and `tests/entrypoints/manifest-policy.test.ts`.
7. Update `PRIVACY.md`, [Browser permissions and privacy](12-browser-permissions-and-privacy.md), and [Store review notes](16-store-review-notes.md).
8. Rebuild and inspect both generated manifests.

Related docs:

- [AI proposals and ChatGPT bridge](10-ai-proposals-and-chatgpt-bridge.md)
- [Entities source reference](reference/source/entities.md)
