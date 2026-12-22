# Rasid SignalR backend

This folder contains the optional ASP.NET Core SignalR backend named `Rasid.Server`. It targets `net10.0` and matches commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22.

## Capabilities and routes

The backend runs these tasks:

- Polls `mostaql`, `khamsat`, and `nafezly` listing pages on a schedule.
- Applies per-domain rate limiting and retries, with optional headless Playwright fallback on bot challenges.
- Deduplicates job keys in SQLite by default, with an in-memory fallback option.
- Enriches newly seen jobs from detail pages and filters stale Khamsat requests before broadcast.
- Broadcasts `NewJobsDetected` and `AdminMessageReceived` events to connected SignalR clients.

The application exposes these routes:

- `GET /health`
- `GET /api/providers`
- `POST /api/admin/broadcast`
- `GET /broadcast-tool`
- SignalR hub at `/jobNotificationHub`

## Requirements and toolchain

The root [global.json](../global.json) pins .NET SDK `10.0.404` with `latestFeature` roll-forward, prerelease SDKs disabled, and `Microsoft.Testing.Platform` as the test runner. Build rules in [Directory.Build.props](Directory.Build.props) enable .NET analyzers, code-style checks, deterministic builds, warnings as errors, and package lock files.

Package versions live in [Directory.Packages.props](Directory.Packages.props) with central package management. App and test lock files are tracked at [src/packages.lock.json](src/packages.lock.json) and [tests/Rasid.Server.Tests/packages.lock.json](tests/Rasid.Server.Tests/packages.lock.json).

The manual workflow [server-dotnet.yml](../.github/workflows/server-dotnet.yml) runs on `workflow_dispatch` only. It executes locked restore, Release build, tests, and a publish smoke check.

## Run locally

Run these commands from `server/src/` to start the server:

1. Restore packages with locked mode.
2. Build the project.
3. Run the server.

```bash
dotnet restore --locked-mode
dotnet build
dotnet run --project Rasid.Server.csproj
```

By default, the server listens on `http://localhost:5000` and `https://localhost:5001`. Swagger UI is available only in the `Development` environment.

## Configure the server

Copy [src/appsettings.example.json](src/appsettings.example.json) to `src/appsettings.json` for local overrides. Git ignores `src/appsettings.json`. The example template contains these main settings:

```json
{
    "Urls": "http://localhost:5000;https://localhost:5001",
    "JobScraper": {
        "InitialDelaySeconds": 5,
        "CheckIntervalSeconds": 60,
        "MaxSeenJobs": 5000,
        "MaxConcurrentEnrichmentsPerPlatform": 3,
        "KhamsatPublishFreshnessHours": 48,
        "DbPath": "seen_jobs.db",
        "UseInMemoryCache": false,
        "SeenJobRetentionDays": 14
    },
    "Crawler": {
        "EnableHeadlessFallback": true,
        "PerDomainDelayMilliseconds": 1000,
        "JitterMaxMilliseconds": 500,
        "RequestTimeoutSeconds": 20,
        "MaxRetries": 3
    },
    "Cors": {
        "Mode": "AllowAll",
        "AllowedOrigins": []
    },
    "AdminToken": "change-me-in-production"
}
```

Do not use `Cors:Mode=AllowAll` in `Production`. Startup fails in `Production` when `AllowAll` is active because credentials are enabled. Use `AllowConfiguredOrigins` and set exact origins in `Cors:AllowedOrigins`.

Replace `AdminToken` before deploying. Startup fails in every environment when `AdminToken` is empty, and fails in `Production` when it equals `change-me-in-production`.

## Validate and maintain

Run these commands from the repository root to match CI checks:

```bash
dotnet restore server/src/Rasid.Server.sln --locked-mode
dotnet build server/src/Rasid.Server.sln -c Release --no-restore
dotnet test server/src/Rasid.Server.sln -c Release --no-build
```

Run a publish smoke check before backend releases:

```bash
dotnet publish server/src/Rasid.Server.csproj -c Release --no-restore -o /tmp/rasid-server-publish
```

Check for outdated or vulnerable packages after updating [Directory.Packages.props](Directory.Packages.props):

```bash
dotnet restore server/src/Rasid.Server.sln
dotnet list server/src/Rasid.Server.sln package --outdated
dotnet list server/src/Rasid.Server.sln package --vulnerable --include-transitive
```

## Integration notes

- The extension manifest permits `https://rasid.runasp.net/*` and `http://localhost/*`, but the extension runtime always connects to `https://rasid.runasp.net/jobNotificationHub`.
- `POST /api/admin/broadcast` requires the `X-Admin-Token` header and a JSON body with `Message` and optional `Url`. Requests are limited to 5 per minute per client IP address.
- `GET /broadcast-tool` serves an Arabic HTML form that posts to `/api/admin/broadcast`. The password input starts empty and contains no embedded token.

## Key files

- [src/Program.cs](src/Program.cs) configures services, SignalR, rate limiting, CORS, and endpoints.
- [src/Crawler/](src/Crawler) contains the HTTP crawler engine, challenge detector, rate limiter, and Playwright fallback.
- [src/Storage/](src/Storage) contains `SqliteSeenJobCache` and `InMemorySeenJobCache`.
- [src/Workers/](src/Workers) contains `JobPollingWorker`, `ScrapeCycleRunner`, `JobChannel`, and `JobBroadcastingWorker`.
- [src/Platforms/](src/Platforms) contains platform scrapers and `KhamsatFreshnessPolicy`.
- [src/Endpoints/](src/Endpoints) contains health, provider, admin broadcast, token comparison, and broadcast tool endpoints.
- [tests/Rasid.Server.Tests/](tests/Rasid.Server.Tests) contains 14 xUnit v3 test files using `Microsoft.Testing.Platform`.

## Further reading

- [Backend reference](docs/backend-reference.md)

## License

This backend is licensed under the [MIT License](LICENSE).
