# Source reference: app popup

This snapshot reflects commit `c6bc9ec` and package version `1.3.1` as of `2026-12-22`.

All modules in this document run in the extension action popup.

## `src/app/popup/index.ts`

This module controls popup statistics, manual scans, the notifications toggle, source diagnostics, the admin message banner, language switching, and opening the dashboard.

This module imports these assets and helpers.

- Styles `../../shared/dom/icon-shim.css` and `./popup.css` are imported directly.
- Background helpers `requestCheckNow` and `requestDebugFetch` send runtime commands.
- Localization helpers include `t`, `getLanguage`, `setLanguage`, `getDirection`, `formatDate`, and `AppLanguage`.
- Types include `MonitoringRepository`, `AdminMessage`, and `PopupDependencies`, which requires `monitoringRepository` and `adminMessages` with optional `language`.

### Constants

- `POPUP_REFRESH_INTERVAL_MS = 30_000`.

### Functions

| Function                                     | Purpose                                                                | Inputs                          | Outputs             | Side effects, errors, and security                                                                |
| -------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| `getElement(id)`                             | Looks up a typed element by ID on `document`.                          | element ID                      | element or `null`   | DOM helper.                                                                                       |
| `createIcon(iconClass)`                      | Creates an icon element with class `fas <iconClass>`.                  | icon class                      | `HTMLElement`       | DOM helper.                                                                                       |
| `setButtonContent(button, iconClass, label)` | Updates a button icon and label while keeping any inner `span[id]`.    | button, icon class, label       | `void`              | Preserves span IDs so later translation calls keep matching button label nodes.                   |
| `formatLastCheck(lastCheckValue)`            | Formats the last check timestamp using localized relative labels.      | string, `null`, or `undefined`  | string              | Uses `t('popup.last_check_*')` and `formatDate()`. Falls back when missing or invalid.            |
| `updateToggleUi(button, isEnabled)`          | Updates notification toggle styling, icon, and text.                   | button, boolean                 | `void`              | Uses `secondary` with `fa-bell` when enabled and `toggle-off` with `fa-bell-slash` when disabled. |
| `applyPopupTranslations(root)`               | Sets `lang`, `dir`, text labels, and `aria-label` attributes.          | optional `Document`             | `void`              | Translates popup header, banner, stats, action buttons, footer links, and section labels.         |
| `showPopupStatus(tone, message)`             | Shows a status message in `#connectionReport`.                         | tone, message string            | `void`              | Sets tone class and updates text content.                                                         |
| `hidePopupStatus()`                          | Clears and hides `#connectionReport`.                                  | none                            | `void`              | Resets class to `connection-report hidden`.                                                       |
| `isSafeHttpUrl(value)`                       | Checks that a URL uses `http:` or `https:`.                            | URL string                      | boolean             | Guards `adminMessageLink.href` against unsafe schemes.                                            |
| `renderAdminMessageBanner(messages)`         | Displays the latest unread admin broadcast and unread count badge.     | `AdminMessage[]`                | `void`              | Hides banner if no unread messages exist. Shows link only when `isSafeHttpUrl()` passes.          |
| `loadStats(deps)`                            | Reads monitoring overview and updates counters and last check text.    | `PopupDependencies`             | `Promise<void>`     | Writes `lastCheck`, `todayCount`, and `totalSeen` from `overview.seenJobsCount`.                  |
| `syncNotificationToggle(deps)`               | Syncs `#toggleNotificationsBtn` with stored state.                     | `PopupDependencies`             | `Promise<void>`     | Reads `monitoringRepository.getNotificationsEnabled()`.                                           |
| `createPopupController(deps)`                | Builds the popup controller with `init` and `destroy`.                 | `PopupDependencies`             | `{ init, destroy }` | Handles buttons, language toggle, 30,000 ms refresh timer, and storage change listener.           |
| `init()` inner                               | Loads stored language, applies translations, binds, and starts timers. | none                            | `Promise<void>`     | Listens on `browser.storage.onChanged` or `local.onChanged` to refresh unread admin messages.     |
| `destroy()` inner                            | Clears the refresh interval and removes the storage listener.          | none                            | `void`              | Called on `pagehide` and `beforeunload`.                                                          |
| `bootstrapPopup(root, deps)`                 | Creates and starts the popup controller with unload cleanup.           | optional document, dependencies | `void`              | Registers once-only `pagehide` and `beforeunload` listeners calling `controller.destroy()`.       |

### Runtime messages and storage calls

The popup sends these background messages.

- `requestCheckNow()` triggers a manual scan, adds `is-loading` while running, reloads stats, and reports failure or success.
- `requestDebugFetch()` probes enabled platforms and reports byte length or errors in `#connectionReport`.

The popup calls these repository and storage methods.

- `monitoringRepository.getOverview()`.
- `monitoringRepository.getNotificationsEnabled()`.
- `monitoringRepository.setNotificationsEnabled(newState)`.
- `adminMessages.getAdminMessages()`.
- `adminMessages.markAdminMessagesRead()`.
- Optional `language.getLanguage()` and `language.setLanguage(nextLang)`.

The popup uses these browser APIs.

- `browser.tabs.create({ url: browser.runtime.getURL('/dashboard.html') })` opens the dashboard.
- `browser.storage.onChanged` (with fallback to `browser.storage.local.onChanged`) refreshes the admin message banner when `areaName` is absent or `'local'` and `adminMessages` changed.

### Failure behavior

- Async action buttons set `disabled` and `aria-busy="true"` while requests are pending.
- Failed notification toggles attempt to resync button state from storage.
- Failed stats refresh or admin message reads log warnings without breaking other popup controls.

## `src/app/popup/popup.css`

This stylesheet styles the dark monochrome popup shell (`376px` wide, `520px` minimum height, `600px` maximum height). It defines these layout rules:

- Imports the Cairo Google Font stylesheet on line 1.
- Styles the header, `.lang-toggle-btn`, admin message banner, 2-column stats panel, status indicator, action buttons, and `#connectionReport`.
- Mirrors directional icon classes under `[dir='ltr']`.
- Renders `.popup-footer` as a 3-column CSS grid (`grid-template-columns: repeat(3, 1fr)`).
- Applies reduced-motion overrides under `@media (prefers-reduced-motion: reduce)`.

These documents cover related UI and background details.

- [Popup and dashboard UI](../../11-ui-popup-dashboard.md)
- [App background reference](app-background.md)
