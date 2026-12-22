# Source reference: app content and bridge

This snapshot reflects commit `c6bc9ec` and package version `1.3.1` as of `2026-12-22`.

These modules run inside marketplace content scripts, the injected ChatGPT bridge script, and the repository factory used by extension pages and scripts.

## `src/app/content/bootstrapPlatformContent.ts`

This module polls the active route, observes targeted DOM mutations, retries deferred mounts, and disposes old UI contributions on route changes or unload.

### Constants

- `DEFAULT_ROUTE_POLL_INTERVAL_MS = 500`.
- `DEFAULT_OBSERVATION_DISCOVERY_WINDOW_MS = 12_000`.
- `DEFAULT_DEFERRED_RETRY_DELAYS_MS = [250, 750, 1_500, 3_000]`.

### Types

- `BootstrapPlatformContentOptions` accepts `adapter`, optional `document`, optional `observationDiscoveryWindowMs`, optional `deferredRetryDelaysMs`, optional `routePollIntervalMs`, and `services`.

### Functions

| Function                            | Purpose                                                    | Inputs                            | Outputs        | Side effects, errors, and security                                                                              |
| ----------------------------------- | ---------------------------------------------------------- | --------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------- |
| `getCurrentPage(adapter, doc)`      | Computes the current `PlatformPage` from the document URL. | platform adapter, document        | `PlatformPage` | Delegates routing to `adapter.matchPage()`.                                                                     |
| `bootstrapPlatformContent(options)` | Starts route polling, mutation observing, and UI mounting. | `BootstrapPlatformContentOptions` | `void`         | Schedules runs with `requestAnimationFrame`. Waits for `DOMContentLoaded` when `doc.readyState` is `'loading'`. |

Internal runtime behavior:

- `runContributions()` tears down permanently when `adapter.isContextValid()` returns false.
- On page key change, it disposes active mounts, cancels deferred retries, resets the 12,000 ms discovery window, and remounts matching contributions.
- Contributions returning `{ kind: 'deferred' }` schedule retries using `deferredRetryDelaysMs`.
- `resolveObservationTargets()` uses `adapter.getObservationTargets()` when connected targets exist. Otherwise it observes `document.documentElement` only until the discovery window expires.
- `pagehide` pauses timers and observers when `event.persisted` is true, and permanently tears down and disposes mounts otherwise. `pageshow` resumes after bfcache restore when the adapter context is still valid.

## `src/app/content/bootstrapPlatformAutofill.ts`

This module watches queued proposal autofill drafts for the active platform and applies them when the matching project page and form fields become ready.

### Constants

- `DEFAULT_AUTOFILL_POLL_INTERVAL_MS = 500`.
- `DEFAULT_AUTOFILL_MAX_AGE_MS = 5 * 60 * 1000`.

### Types

- `BootstrapPlatformAutofillOptions` accepts `adapter`, `proposalRepository` (`getQueuedAutofill`, `clearQueuedAutofill`, `onQueuedAutofillChanged`), optional `document`, optional `pollIntervalMs`, and optional `maxDraftAgeMs`.

### Functions

| Function                              | Purpose                                                       | Inputs                             | Outputs                | Side effects, errors, and security                                                                         |
| ------------------------------------- | ------------------------------------------------------------- | ---------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `getCurrentProjectPage(adapter, doc)` | Matches the current URL and narrows it to project pages.      | platform adapter, document         | project page or `null` | Returns `null` on non-project pages.                                                                       |
| `bootstrapPlatformAutofill(options)`  | Starts autofill polling, mutation observation, and re-arming. | `BootstrapPlatformAutofillOptions` | `PlatformDisposer`     | Returns a disposer that removes listeners, disconnects observers, stops polling, and unsubscribes storage. |

Internal runtime behavior:

- `maybeApplyQueuedAutofill()` ignores runs while disposed, completed, or already in flight.
- When the adapter context is invalid, it calls `dispose()`.
- It clears a draft only when `Date.now() - draft.createdAt > maxDraftAgeMs` or when `adapter.applyProposalAutofill()` returns `{ kind: 'applied' }`.
- Drafts for a different `projectId` remain stored. Drafts returning `'retry'` or `'not-available'` are not cleared by this module.
- After `{ kind: 'applied' }`, it sets `autofillCompleted = true`, disconnects the observer, and stops polling.
- Storage changes reported through `onQueuedAutofillChanged` re-arm autofill by setting `autofillCompleted = false`, checking immediately, and restarting polling.
- Observation targets come from `adapter.getObservationTargets()` with fallback to `document.documentElement`.
- `pagehide` pauses on persisted bfcache navigation and disposes otherwise. `pageshow` resumes when not completed and still valid.

## `src/app/content/createPlatformContentServices.ts`

This module adapts narrowed repositories and background message callers into `PlatformContentServices`.

### Constants

- `MAX_BRIDGE_PROMPT_LENGTH = 20_000`.

### Types

- `PlatformContentServiceDependencies` accepts picked methods from `PromptRepository`, `ProposalRepository`, and `TrackingRepository`.

### Functions

| Function                                      | Purpose                                                          | Inputs                      | Outputs                    | Side effects, errors, and security                                                                                |
| --------------------------------------------- | ---------------------------------------------------------------- | --------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `normalizeProposalGenerationResult(response)` | Maps `GenerateProposalResponse` to `ProposalGenerationResult`.   | `GenerateProposalResponse`  | `ProposalGenerationResult` | Converts failures to `{ kind: 'error' }`. Preserves direct and bridge fields.                                     |
| `getBridgeFailureMessage(reason)`             | Maps bridge failure reasons to Arabic UI strings.                | failure reason              | string                     | Covers `permission-denied`, `unsupported`, `tab-open-failed`, and `injection-failed`.                             |
| `clampString(value, maxLength)`               | Slices strings longer than `maxLength`.                          | optional string, max length | string or `undefined`      | Pure helper.                                                                                                      |
| `sanitizeAiRequestContext(context)`           | Clamps request context fields before messaging the background.   | `AiRequestContext`          | `AiRequestContext`         | Caps title at 300, description at 8,000, URL at 2,048, other strings at 1,000, tags at 30, and attachments at 10. |
| `createPlatformContentServices(deps)`         | Builds prompt, tracking, proposal, download, and toast services. | narrowed repositories       | `PlatformContentServices`  | Clamps bridge prompts to 20,000 characters. Throws on bridge or ZIP failure. `toast()` logs with `console.info`.  |

## `src/app/chatgpt-bridge/index.ts`

This module reads pending ChatGPT bridge prompts from storage and locates a visible editable ChatGPT input. It inserts the prompt without submitting and watches briefly for hydration resets.

### Constants

- `CHAT_INPUT_WAIT_TIMEOUT_MS = 25_000`.
- `INITIAL_INJECTION_DELAY_MS = 1_000`.
- `STORAGE_CHANGE_INJECTION_DELAY_MS = 500`.
- `STABILITY_WINDOW_MS = 2_500`.
- `STABILITY_CHECK_INTERVAL_MS = 200`.

### Runtime state

The module stores singleton state on `window.__rasidChatgptBridgeState__` with `injectedPromptIds`, `inFlightPromptIds`, `storageListenerRegistered`, optional `lastInjectedPrompt`, and optional `stabilityCleanup`.

### Functions

| Function                                                     | Purpose                                                                       | Inputs                         | Outputs                               | Side effects, errors, and security                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------ | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `getBridgeRuntimeState()`                                    | Initializes or returns `window.__rasidChatgptBridgeState__`.                  | none                           | `ChatgptBridgeRuntimeState`           | Prevents duplicate storage listeners across re-injections.                                                            |
| `isElementMounted(element)`                                  | Checks whether an element is connected to the DOM.                            | element or `null`              | boolean                               | Checks `isConnected` with `document.contains` fallback.                                                               |
| `isElementVisible(element)`                                  | Checks whether an element and its ancestors are visible.                      | element or `null`              | boolean                               | Checks `hidden`, `aria-hidden`, inline styles, `checkVisibility()`, and `getComputedStyle()`.                         |
| `isEditableChatInput(element)`                               | Checks whether an element can accept text input.                              | element or `null`              | boolean                               | Rejects disabled, `aria-disabled`, `readOnly`, and `contenteditable="false"` elements.                                |
| `isReadyChatInput(element)`                                  | Checks both editability and visibility.                                       | element or `null`              | type guard                            | Internal input readiness check.                                                                                       |
| `findChatInput()`                                            | Locates the active ChatGPT prompt field.                                      | none                           | textarea, editable element, or `null` | Checks `#prompt-textarea`, forms containing a send button, and ProseMirror fallbacks.                                 |
| `waitForChatInput(timeoutMs)`                                | Waits for a ready ChatGPT input field.                                        | timeout in ms                  | promise of element or `null`          | Uses `MutationObserver` plus a 100 ms polling timer until ready or timed out.                                         |
| `getEditorText(element)`                                     | Reads current text from an input or contenteditable element.                  | `HTMLElement`                  | string                                | Reads `value` for form controls and `innerText` or `textContent` otherwise.                                           |
| `writePromptToEditable(inputField, prompt)`                  | Writes prompt text into a contenteditable element.                            | input element, prompt string   | `void`                                | Attempts `document.execCommand('insertText')`, falls back to `beforeinput` plus `<p>` and `<br>` nodes, fires events. |
| `applyPromptToInput(inputField, prompt)`                     | Inserts prompt into a textarea, input, or contenteditable field.              | input element, prompt string   | `void`                                | Uses the native `value` setter on inputs and textareas and dispatches `input` and `change`.                           |
| `isPromptInElement(element, prompt)`                         | Verifies the first 30 normalized characters of the prompt exist in the input. | element, prompt string         | boolean                               | Treats blank prompts as present.                                                                                      |
| `startHydrationWatcher(state, record, durationMs, interval)` | Restores prompt text if page hydration clears it within 2,500 ms.             | state, pending record, timings | `void`                                | Polls every 200 ms. Stops on trusted `input`, `keydown`, `paste`, `submit`, send button clicks, or timeout.           |
| `injectPrompt(deps, state, pendingPrompt?)`                  | Validates host, waits for input, injects, verifies, and clears by ID.         | deps, state, optional record   | `Promise<void>`                       | Requires matching allowed host. Preserves the pending prompt on timeout or failed check so later retries can succeed. |
| `initChatgptBridge(deps)`                                    | Registers one storage listener and triggers initial injection.                | `ChatgptBridgeDependencies`    | `void`                                | Skips storage-driven injection while `document.visibilityState` is `'hidden'`. Does not submit the prompt.            |

## `src/app/repositories/browser-repositories.ts`

This module creates scoped repository bundles for each execution context so content scripts and the ChatGPT bridge only receive the repositories they require.

This module exports these repository bundle types.

- `BrowserRepositories` holds `extensionStorage`, `backupRepository`, `monitoringRepository`, `promptRepository`, `proposalRepository`, `settingsRepository`, and `trackingRepository`.
- `PlatformContentRepositories` holds `promptRepository`, `proposalRepository`, and `trackingRepository`.
- `PopupRepositories` holds `monitoringRepository` and `extensionStorage`.
- `ChatGptBridgeRepositories` holds `proposalRepository` only.

### Functions

| Function                              | Purpose                                                               | Inputs | Outputs                       | Side effects, errors, and security                               |
| ------------------------------------- | --------------------------------------------------------------------- | ------ | ----------------------------- | ---------------------------------------------------------------- |
| `createStorageComposition()`          | Builds local and session storage clients, secret storage, and facade. | none   | internal composition object   | Creates browser storage clients for `local` and `session` areas. |
| `composeBrowserStorage()`             | Builds the full repository composition for extension pages.           | none   | `BrowserStorageComposition`   | Instantiates all 6 repositories plus `extensionStorage`.         |
| `createBrowserRepositories()`         | Public factory for the dashboard.                                     | none   | `BrowserRepositories`         | Exposes all repositories to the trusted dashboard page.          |
| `createPlatformContentRepositories()` | Narrow factory for marketplace content scripts.                       | none   | `PlatformContentRepositories` | Omits backup, settings, and monitoring repositories.             |
| `createPopupRepositories()`           | Narrow factory for the action popup.                                  | none   | `PopupRepositories`           | Exposes monitoring repository and `extensionStorage`.            |
| `createChatGptBridgeRepositories()`   | Narrow factory for the injected ChatGPT bridge script.                | none   | `ChatGptBridgeRepositories`   | Exposes only `proposalRepository`.                               |

These documents cover related content and platform details.

- [Content scripts and platforms](../../09-content-scripts-and-platforms.md)
- [Mostaql platform reference](platforms-mostaql.md)
- [Khamsat platform reference](platforms-khamsat.md)
- [Nafezly platform reference](platforms-nafezly.md)
