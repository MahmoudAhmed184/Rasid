## Summary

<!-- State what changed, why it changed, and how it affects users or reviewers. -->

Fixes #

## Change type

- [ ] Bug fix
- [ ] Feature
- [ ] Refactor
- [ ] Documentation
- [ ] Test or validation
- [ ] Build, packaging, or release
- [ ] Security or privacy

## Affected area

- [ ] Background runtime, alarms, SignalR, polling, notifications, downloads, or offscreen tasks
- [ ] Popup or dashboard UI
- [ ] Localization in English and Arabic
- [ ] Content scripts or platform adapters
- [ ] Mostaql
- [ ] Khamsat
- [ ] Nafezly
- [ ] Direct AI provider mode
- [ ] ChatGPT bridge mode
- [ ] Backend admin broadcast or popup admin messages
- [ ] Storage, backup, import, export, or secret handling
- [ ] Manifest permissions, host permissions, or generated build output
- [ ] Backend server under `server/`
- [ ] Documentation or GitHub metadata

## Release and store-review impact

- [ ] No browser permission or host permission changes
- [ ] No new network destination
- [ ] No new stored data, exported data, or backup schema change
- [ ] No change to supported platform scope
- [ ] No change to AI provider or ChatGPT bridge behavior
- [ ] Standard builds remain ChatGPT bridge only, and direct AI provider mode stays gated by `WXT_ENABLE_UNSAFE_DIRECT_AI=true`
- [ ] `docs/16-store-review-notes.md` and `PRIVACY.md` are updated when needed

Explain any unchecked item above:

```text

```

## Validation

Commands run:

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run format:check`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run lint:firefox`
- [ ] `npm run test:e2e:chrome`
- [ ] `npm run test:e2e:firefox`
- [ ] `dotnet restore server/src/Rasid.Server.sln --locked-mode`
- [ ] `dotnet build server/src/Rasid.Server.sln -c Release --no-restore`
- [ ] `dotnet test server/src/Rasid.Server.sln -c Release --no-build`
- [ ] Backend publish smoke check: `dotnet publish server/src/Rasid.Server.csproj -c Release --no-restore -o /tmp/rasid-server-publish`

Manual checks:

- [ ] Chrome MV3
- [ ] Firefox MV3
- [ ] Popup
- [ ] Dashboard
- [ ] Content script on affected platform
- [ ] Notifications, SignalR, or polling
- [ ] ChatGPT bridge and optional host permission prompt
- [ ] Direct AI provider mode build (`WXT_ENABLE_UNSAFE_DIRECT_AI=true`)
- [ ] Backup, import, export, or download flow

Environment:

- OS:
- Browser and version:
- Build output or dev command used:

## Documentation

- [ ] `README.md` updated for public behavior changes
- [ ] `PRIVACY.md` updated for data handling changes
- [ ] Relevant files under `docs/` updated
- [ ] Source reference docs under `docs/reference/` updated for file, function, storage key, or contract changes
- [ ] `.github/` templates updated for contributor or release workflow changes
- [ ] Not applicable

## Reviewer notes

<!-- Note risks, tradeoffs, screenshots, skipped checks, or follow-up work. Do not include secrets or personal data. -->
