# UI popup and dashboard

This reference describes the Rasid popup and dashboard pages as of 2026-12-22 for release `v1.3.1`.

Both pages are bilingual extension views that support Arabic and English. Their HTML roots load with `lang="ar"` and `dir="rtl"`. Runtime localization switches `lang`, `dir`, and date formatting between `ar` (`ar-EG` locale, `rtl`) and `en` (`en-US` locale, `ltr`).

## Popup

Source files for the popup live in four locations:

- `entrypoints/popup/index.html`
- `entrypoints/popup/main.ts`
- `src/app/popup/index.ts`
- `src/app/popup/popup.css`

The popup renders these controls and data regions:

- Brand header with icon, title, tagline, and language toggle button (**EN** in Arabic mode, **عربي** in English mode).
- Unread admin-message banner (`#adminMessagesBanner`) with a count badge when more than one message is unread, an optional link, and a dismiss button.
- Today's project count (`#todayCount`) and total seen jobs count (`#totalSeen`).
- Last check timestamp (`#lastCheck`), refreshed every 30 seconds while the popup stays open.
- Action buttons for opening the dashboard (`#open-dashboard-btn`), running a manual check (`#checkNowBtn`), toggling notifications (`#toggleNotificationsBtn`), and running source diagnostics (`#checkConnectionBtn`).
- Live status report region (`#connectionReport`) for check, toggle, and diagnostic results.
- Footer links for Mostaql, Khamsat, and Nafezly laid out in a three-column CSS grid (`.popup-footer`).

Popup actions send background messages for manual polling and source diagnostics. `setButtonContent()` preserves the `<span id="...">` translation element inside each button when it updates icon and label text.

Admin broadcasts come from `adminMessages` in `browser.storage.local`. A `storage.onChanged` listener scoped to the `local` area refreshes the banner when `adminMessages` changes. The link renders only when `isSafeHttpUrl()` accepts an `http:` or `https:` URL. Clicking the dismiss button marks stored admin messages as read and hides the banner.

On `pagehide` and `beforeunload`, the popup clears its 30-second refresh interval and removes its storage change listener.

## Dashboard

Source files for the dashboard live in these locations:

- `entrypoints/dashboard/index.html`
- `entrypoints/dashboard/main.ts`
- `src/app/dashboard/index.ts`
- `src/app/dashboard/i18n.ts`
- `src/app/dashboard/tabs.ts`
- `src/app/dashboard/settings.ts`
- `src/app/dashboard/prompts.ts`
- `src/app/dashboard/projects.ts`
- `src/app/dashboard/bid-tracker.ts`
- `src/app/dashboard/connection.ts`
- `src/app/dashboard/dashboard.css`
- `src/app/dashboard/dashboard-bids.css`

The dashboard has six tabs inside the sidebar navigation list:

- **Overview** (`overview-tab`) displays today's count, tracked project count (`visibleTrackedProjects.length`), last check time, and connection status. It also lists up to seven recently checked tracked projects with autofill launch links.
- **Bids Tracker** (`bids-tracker-tab`) fetches Mostaql bid data lazily on first activation. It renders 30-day rolling counters, status breakdown cards, and a timeline with per-second countdown timers.
- **Smart Filters** (`filters-tab`) configures included keywords, excluded keywords, minimum budget, minimum client hiring rate, maximum duration, monitored platforms, and Mostaql category switches.
- **AI Prompts** (`prompts-tab`) lists saved prompt templates and opens the modal editor for adding, editing, and deleting templates.
- **Proposal Templates** (`proposals-tab`) edits the default quick proposal template used for autofill.
- **Advanced Settings** (`settings-tab`) configures language, AI execution mode, ChatGPT URL and host permission button, polling interval, and notification mode. It also exposes quiet hours, notification and sound tests, and backup controls.

The sidebar footer contains the monitoring switch (`#systemToggle`) and the language toggle button (`#langToggleBtn`). The sticky footer contains the live save status region (`#saveStatus`) and the **Save All Settings** button (`#saveAllBtn`).

The dashboard bootstraps six modules in `createDashboardApp()`:

- `createConnectionStatusPanel`
- `createTrackedProjectsPanel`
- `createSettingsForm`
- `createPromptManager`
- `createBidTracker`
- `createTabController`

Switching the language from the sidebar toggle or **Advanced Settings** persists the choice and updates `lang` and `dir`. It calls `applyDashboardTranslations()`, refreshes overview stats, tracked projects, prompts, and connection status, and reloads **Bids Tracker** if loaded.

## Accessibility and direction behavior

The popup and dashboard implement these accessibility and layout behaviors:

- Both pages start with `lang="ar"` and `dir="rtl"` and switch dynamically between Arabic (`rtl`) and English (`ltr`).
- Dashboard tabs use `tablist`, `tab`, and `tabpanel` roles with `aria-selected`, `aria-controls`, `aria-hidden`, and roving `tabIndex`.
- `createTabController()` reverses `ArrowLeft` and `ArrowRight` navigation when `dir="ltr"` and supports `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, and `Space`.
- Async actions report status through live regions (`aria-live="polite"` or `aria-live="assertive"`).
- Form fields have explicit labels and `aria-describedby` help or error links.
- The prompt modal (`#promptModal`) sets `role="dialog"` and `aria-modal="true"` and marks `.dashboard-container` as `inert` and `aria-hidden="true"`. It traps `Tab` and `Shift+Tab` focus, closes on `Escape`, and restores focus to the opener.
- URL, model, and API key inputs (`#aiChatUrl`, `#aiModel`, `#aiApiKey`) set `dir="ltr"`.
- `src/app/popup/popup.css`, `src/app/dashboard/dashboard.css`, and the three content-script `style.css` files include `@media (prefers-reduced-motion: reduce)` rules.

## Settings validation

Saving settings runs `validateSettingsForm()` in `src/app/dashboard/settings.ts`. It checks:

- Visible `.form-control` inputs excluding fields inside `#promptModal`.
- Polling interval bounds (`MIN_POLLING_INTERVAL` is `1` minute, `MAX_POLLING_INTERVAL` is `30` minutes, and default is `1` minute).
- ChatGPT URL protocol (`https:`) and host (`chatgpt.com` or `chat.openai.com`) in ChatGPT bridge mode.
- Model name and API key requirements when `WXT_ENABLE_UNSAFE_DIRECT_AI=true` and direct AI provider mode is selected.
- Native browser validity constraints for URL and numeric inputs.

Storage normalization in `src/shared/storage/modules/settings-storage.ts` repeats these bounds checks before persisting settings.

Direct AI provider controls are rendered only when `WXT_ENABLE_UNSAFE_DIRECT_AI=true`. Normal builds show only ChatGPT bridge settings and normalize `aiExecutionMode` back to `bridge`.

Clicking the ChatGPT permission button calls `requestChatBridgePermission()` directly inside the click handler with no dynamic imports. That keeps the transient user activation gesture intact so Firefox and Zen Browser display the native permission prompt. Editing `#aiChatUrl` re-checks host permission status on `input` and `change` events.

## Backup UI

The dashboard backup controls delegate to `BackupRepository` and apply these rules:

- Export writes a JSON file named `rasid_backup_YYYY-MM-DD.json` and revokes the temporary object URL after the click.
- Import accepts only `.json` files up to 5 MB (`MAX_BACKUP_IMPORT_BYTES`).
- Import rejects payloads that lack a recognized key or specify a `schemaVersion` other than `1`.
- Import displays a confirmation dialog with counts for settings, prompts, tracked projects, recent jobs, seen jobs, and proposal template. It warns when legacy sensitive fields (`settings.aiApiKey`, `aiApiKeySecret`, or `pendingChatGptPrompt`) exist.
- After confirmation, import applies the snapshot, resyncs the background alarm and SignalR connection, and reloads the dashboard after 900 milliseconds.

## Failure behavior

The table below lists how each UI area handles errors.

| UI area        | Failure behavior                                                                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Popup actions  | Shows error text in `#connectionReport` with live updates and re-enables the button in `finally`.                                                        |
| Dashboard save | Stops before persistence on invalid fields, keeps the error banner visible until corrected, and distinguishes save failure from background sync failure. |
| Prompt editor  | Marks empty title or content fields inline with `aria-invalid`, displays `#promptModalStatus`, and disables the save button while a save is active.      |
| Backup import  | Rejects non-JSON files, files over 5 MB, unsupported schema versions, and unrecognized payloads before calling `backupRepository.importAll()`.           |
| Bid tracker    | Renders loading, empty, error with retry button, and populated states, and ignores stale responses using an incrementing `loadSequence`.                 |

Related docs:

- [Dashboard source reference](reference/source/app-dashboard.md)
- [Popup source reference](reference/source/app-popup.md)
