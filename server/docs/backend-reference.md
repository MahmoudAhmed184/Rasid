# Backend reference

This reference describes `Rasid.Server` under `server/src/` at commit `c6bc9ec` and version `v1.3.1` as of 2026-12-22.

## Toolchain and build policy

Both `server/src/Rasid.Server.csproj` and `server/tests/Rasid.Server.Tests/Rasid.Server.Tests.csproj` target `net10.0` with nullable reference types enabled. The root `global.json` pins SDK `10.0.404`, sets `rollForward` to `latestFeature`, disables prerelease SDKs, and configures `Microsoft.Testing.Platform` as the test runner.

`server/Directory.Build.props` sets these build properties:

- `LangVersion` is `latest`.
- `AnalysisLevel` is `latest`.
- `EnableNETAnalyzers` and `EnforceCodeStyleInBuild` are `true`.
- `TreatWarningsAsErrors` is `true`.
- `Deterministic` is `true`.
- `ContinuousIntegrationBuild` and `RestoreLockedMode` are `true` when `CI` equals `true`.
- `RestorePackagesWithLockFile` is `true`.

`server/Directory.Packages.props` manages package versions centrally. The tracked lock files are `server/src/packages.lock.json` and `server/tests/Rasid.Server.Tests/packages.lock.json`.

| Package                                | Version   | Project |
| -------------------------------------- | --------- | ------- |
| `AngleSharp`                           | `1.10.3`  | Server  |
| `Microsoft.Data.Sqlite`                | `11.0.0`  | Server  |
| `Microsoft.Extensions.Http.Resilience` | `11.0.0`  | Server  |
| `Microsoft.Playwright`                 | `1.64.1`  | Server  |
| `Swashbuckle.AspNetCore`               | `11.0.1`  | Server  |
| `Microsoft.AspNetCore.Mvc.Testing`     | `10.0.15` | Tests   |
| `Microsoft.NET.Test.Sdk`               | `18.12.0` | Tests   |
| `xunit.runner.visualstudio`            | `4.0.1`   | Tests   |
| `xunit.v3`                             | `4.0.3`   | Tests   |

`.github/workflows/server-dotnet.yml` triggers only on `workflow_dispatch`. It runs locked restore, Release build, Release tests, and `dotnet publish server/src/Rasid.Server.csproj -c Release --no-restore`.

## Application bootstrap

`server/src/Program.cs` registers `TimeProvider.System`, validated options, Swagger, SignalR, rate limiting, and CORS. It also registers the `"RasidCrawler"` HTTP client, crawler services, seen-job cache, SignalR broadcaster, `JobChannel`, two hosted workers, and three platform scrapers.

SignalR hub options in `Program.cs`:

- `EnableDetailedErrors` equals `builder.Environment.IsDevelopment()`.
- `MaximumReceiveMessageSize` is `131072` bytes, equal to `128 KB`.
- `ClientTimeoutInterval` is `30` seconds.
- `KeepAliveInterval` is `15` seconds.
- `HandshakeTimeout` is `15` seconds.

The `"AdminBroadcast"` rate limiter policy rejects excess requests with HTTP `429`. It uses a fixed window of `5` permits per `1` minute, `QueueLimit` of `0`, partitioned by `httpContext.Connection.RemoteIpAddress` or `"unknown"`.

The `"RasidCrawler"` HTTP client shares a singleton `CookieContainer`, enables `AutomaticDecompression = DecompressionMethods.All`, and attaches Polly `AddStandardResilienceHandler`. Retry attempts use exponential backoff with jitter. When `MaxRetries` is `0`, `MaxRetryAttempts` is set to `1` and `ShouldHandle` returns `false`.

## Crawler subsystem

### `src/Crawler/CrawlerEngine.cs`

`CrawlerEngine` implements `ICrawlerEngine`. It validates absolute URLs, calls `PerDomainRateLimiter.DelayIfNeededAsync()`, sends GET requests with Chrome-like headers and `Accept-Language: ar,en;q=0.9`, and returns typed `ScrapeResult<IDocument>` values.

- HTTP `404` returns `ScrapeResult<IDocument>.NotFound`.
- Challenge responses trigger `IHeadlessBrowserService.FetchHtmlAsync()` when `Crawler:EnableHeadlessFallback` is `true` and a browser service exists. If fallback HTML is non-empty and passes `ChallengeDetector.LooksLikeBotChallenge()`, it is parsed and returned as success. Otherwise `ChallengeBlocked` is returned.
- Non-success HTTP statuses return `Failed` with `ScrapeErrorKind.HttpFailure`.
- Empty bodies return `Failed` with `ScrapeErrorKind.ParseFailure`.
- Valid HTML is parsed with AngleSharp `HtmlParser`.

### `src/Crawler/ChallengeDetector.cs`

`ChallengeDetector.IsChallenge(response, body)` classifies anti-bot responses using these rules in order:

1. Returns `true` for HTTP `202`.
2. Returns `true` when headers include `x-amzn-waf-action`, `cf-mitigated`, or `cf-chl-bypass`.
3. For HTTP `403`, `503`, or `429`, returns `true` when the `cf-ray` header exists or `LooksLikeBotChallenge(body)` is `true`.
4. Returns `false` when `body` is `null`.
5. Returns `false` for `2xx` responses containing any marketplace marker: `project-row`, `forum_post`, `project-box`, `main-nafez-box-styles`, `project-post__body`, or `replace_urls`.
6. Otherwise returns `LooksLikeBotChallenge(body)` using 10 case-insensitive `SearchValues<string>` markers.

### `src/Crawler/PerDomainRateLimiter.cs`

`PerDomainRateLimiter` maintains one `DomainGate` semaphore and last-request timestamp per host, case-insensitively. Each request waits until `PerDomainDelayMilliseconds` plus random jitter in `[0, JitterMaxMilliseconds)` has elapsed since the previous request to the same host.

### `src/Crawler/PlaywrightHeadlessBrowserService.cs`

`PlaywrightHeadlessBrowserService` implements `IHeadlessBrowserService`. It rejects non-HTTP and non-HTTPS URLs and serializes browser launches with a `SemaphoreSlim(1, 1)`. It launches headless Chromium and aborts `image`, `font`, `stylesheet`, and `media` requests. Navigation uses `WaitUntilState.DOMContentLoaded` with a `30000` ms timeout, followed by a `2` second wait. Solved cookies for the target host or its parent domain are copied into the shared `CookieContainer`. It returns `null` for non-OK responses or runtime errors.

## Storage subsystem

`Program.cs` selects `InMemorySeenJobCache` when `JobScraper:UseInMemoryCache` is `true` or `JobScraper:DbPath` equals `":memory:"` case-insensitively. Otherwise it registers `SqliteSeenJobCache`.

### `src/Storage/SqliteSeenJobCache.cs`

`SqliteSeenJobCache` implements `ISeenJobCache`, `IAsyncDisposable`, and `IDisposable`. Relative `DbPath` values resolve against `IHostEnvironment.ContentRootPath` or `AppContext.BaseDirectory`. It serializes database access with a `SemaphoreSlim(1, 1)` and clamps `_maxEntries` to at least `100` and `_retentionDays` to at least `1`.

On first use, it opens SQLite with `WAL` mode, `synchronous = NORMAL`, `busy_timeout = 5000`, `temp_store = MEMORY`, `cache_size = -2000`, and `mmap_size = 67108864`. It creates table `SeenJobs (PlatformId, JobId, SeenAtUtc)` with primary key `(PlatformId, JobId)` and index `IX_SeenJobs_SeenAtUtc`. Reads batch up to `100` job IDs per platform query. Writes run in one transaction and batch up to `50` rows per insert. Each write deletes rows older than `SeenJobRetentionDays` and trims the oldest rows above `MaxSeenJobs`.

### `src/Storage/InMemorySeenJobCache.cs`

`InMemorySeenJobCache` stores keys in a `HashSet<JobKey>` and FIFO `Queue<JobKey>` guarded by a lock. It clamps `maxEntries` to at least `1`, evicts oldest keys when full, and does not persist across restarts or prune by retention age.

## Workers and pipeline

### `src/Workers/JobPollingWorker.cs`

This `BackgroundService` waits for `JobScraper:InitialDelaySeconds`, then invokes `IScrapeCycleRunner.RunOnceAsync()` on a `PeriodicTimer` every `JobScraper:CheckIntervalSeconds` seconds. Unhandled cycle errors are logged without stopping the worker.

### `src/Workers/ScrapeCycleRunner.cs`

`ScrapeCycleRunner` prevents overlapping runs with a non-blocking `SemaphoreSlim(1, 1)`. It creates an async DI scope per cycle and iterates over all registered `IJobPlatformScraper` services.

1. Calls `FetchListingsAsync()` and logs non-success outcomes without stopping other platforms.
2. Skips empty listing results.
3. On the first non-empty result per platform in the current process, stores all listing keys in `ISeenJobCache`, adds the platform to `_primedPlatforms`, and broadcasts nothing.
4. Queries `GetUnseenAsync()` on later cycles.
5. Enriches unseen jobs in parallel with `MaxDegreeOfParallelism` set to `Math.Max(1, MaxConcurrentEnrichmentsPerPlatform)`.
6. For Khamsat jobs, classifies each enriched item with `KhamsatFreshnessPolicy.Classify()`. `Fresh` items are remembered and queued. `Stale` items are remembered only. `Retry` items are neither remembered nor queued.
7. Writes queued jobs to `JobChannel.Writer`.

Because `_primedPlatforms` lives in memory, each process restart treats the first non-empty scrape per platform as a new baseline. This holds even when `SqliteSeenJobCache` stores older keys.

### `src/Workers/JobChannel.cs` and `src/Workers/JobBroadcastingWorker.cs`

`JobChannel` wraps a bounded `Channel<JobListing>` with default capacity `2000`, minimum `100`, `FullMode = Wait`, `SingleReader = true`, and `SingleWriter = false`. `JobBroadcastingWorker` reads up to `50` items per batch, builds a `NewJobsDetectedMessage`, and calls `IJobBroadcaster.BroadcastNewJobsAsync()`.

## Platform scrapers

`PlatformScraperServiceCollectionExtensions.AddPlatformScraper<TScraper>()` registers scrapers as singletons with `TryAddEnumerable`. All scrapers inherit from `JobPlatformScraperBase`, which supplies `LoadDocumentAsync()`, `WithCacheBuster()` using `_cb=<unixMs>`, `AbsoluteUrl()`, `ResolvePlatformUrl()`, `CleanText()`, and `NullIfEmpty()`.

| Scraper                  | Platform ID | Listing URL                                | Listing fields                                                                          | Detail enrichment fields                                                                                                            |
| ------------------------ | ----------- | ------------------------------------------ | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `MostaqlPlatformScraper` | `mostaql`   | `https://mostaql.com/projects?sort=latest` | `Id`, `Title`, `Budget`, `Time`, `Url`, `Poster`, `PostedAt`, `BidsText`                | `Description`, `HiringRate`, `Status`, `Communications`, `Duration`, `Budget`, `RegistrationDate`, `ClientName`, `PostedAt`, `Tags` |
| `KhamsatPlatformScraper` | `khamsat`   | `https://khamsat.com/community/requests`   | `Id`, `Title`, `Budget` (empty), `Time`, `Url`, `Poster`, `LastInteractionAt`           | `Description` (longest selector match), `PostedAt` (sidebar publish date first), `ClientName`                                       |
| `NafezlyPlatformScraper` | `nafezly`   | `https://nafezly.com/projects`             | `Id`, `Title`, `Budget`, `Time`, `Url`, `Poster`, `BidsText`, `Description`, `Duration` | `Description`, `Status`, `Duration`, `Budget`, `ClientName`, `PostedAt`, `BidsText`, `Tags`                                         |

### `src/Platforms/KhamsatFreshnessPolicy.cs`

`KhamsatFreshnessPolicy` prevents stale Khamsat community requests from being broadcast when bumped by recent replies. It parses `DD/MM/YYYY [HH:mm[:ss]] [GMT]`, invariant `DateTimeOffset` strings, and 12 standard Arabic month names after normalizing Arabic-Indic and Extended Arabic-Indic digits.

- `Retry` is returned when `PostedAt` is missing or unparseable.
- `Fresh` is returned when `PostedAt >= now - KhamsatPublishFreshnessHours`.
- `Stale` is returned otherwise.

## Models and contracts

`JobListing` is an immutable record with these fields: `Id`, `PlatformId`, `Title`, `Budget`, `Time`, `Url`, `Poster`, `PostedAt`, `LastInteractionAt`, `BidsText`, `Description`, `HiringRate`, `Status`, `Communications`, `Duration`, `RegistrationDate`, `ClientName`, `ClientType`, and `Tags`. Calling `Apply(JobDetails)` returns a merged copy and preserves non-empty non-default `Budget` values.

`JobNotificationPayloads.cs` defines the serialized JSON records:

- `ConnectedPayload` with `connectionId`, `timestamp`, and `message`.
- `AdminMessagePayload` with `id`, `message`, `createdAt`, and optional `url`.
- `JobListingPayload` with the 19 camelCase properties of `JobListing`.
- `NewJobsDetectedPayload` with `timestamp`, `count`, `platforms`, and `jobs`.

`ScrapingContracts.cs` defines `JobPlatformDescriptor`, `JobKey`, `NewJobsDetectedMessage`, `ScrapeOutcomeKind`, `ScrapeErrorKind`, `ScrapeError`, and `ScrapeResult<T>`. `AdminMessageRequest.cs` defines `Message` and optional `Url`.

## SignalR hub contract

`JobNotificationHub` maps to `/jobNotificationHub` and uses the strongly typed `IJobNotificationClient` interface.

| Event or method        | Direction        | Payload shape                                                     |
| ---------------------- | ---------------- | ----------------------------------------------------------------- |
| `Connected`            | Server to client | `{ connectionId, timestamp, message }` sent on `OnConnectedAsync` |
| `NewJobsDetected`      | Server to client | `{ timestamp, count, platforms, jobs }`                           |
| `AdminMessageReceived` | Server to client | `{ id, message, createdAt, url }`                                 |
| `Ping`                 | Client to server | No arguments                                                      |
| `Pong`                 | Server to client | UTC `DateTime` timestamp sent to caller                           |

`SignalRJobBroadcaster` catches and logs broadcast failures except caller-requested cancellation.

## HTTP endpoints

`EndpointRouteExtensions.MapRasidEndpoints()` registers four HTTP routes.

### `GET /health`

Returns HTTP `200` with JSON containing `status` set to `"ok"`, UTC `serverTimeUtc`, and `hubPath` set to `"/jobNotificationHub"`.

### `GET /api/providers`

Returns HTTP `200` with an array of registered scrapers, each containing `id`, `name`, and `listingUrl`.

### `POST /api/admin/broadcast`

Requires header `X-Admin-Token` and JSON body `{ "Message": "...", "Url": "..." }`. Uses the `"AdminBroadcast"` rate limit policy of `5` requests per minute per client IP address.

- Missing or invalid token returns HTTP `401`. Token comparison in `AdminTokenComparer` hashes both UTF-8 tokens with SHA-256 and calls `CryptographicOperations.FixedTimeEquals()`.
- Null body or blank `Message` returns HTTP `400`.
- Trimmed `Message` longer than `1000` characters returns HTTP `400`.
- Non-absolute or non-HTTP, non-HTTPS `Url` returns HTTP `400`.
- Valid requests broadcast `AdminMessageReceived` to all clients and return HTTP `200` with `{ "success": true, "broadcasted": true }`.
- Excess requests return HTTP `429`.

### `GET /broadcast-tool`

Returns an Arabic HTML page served as `text/html; charset=utf-8` that submits to `POST /api/admin/broadcast`. The password input renders empty with `autocomplete="current-password"` and embeds no token.

## Configuration and validation

Options classes are validated on startup via `ValidateOnStart()`.

| Section      | Key                                   | Default                     | Validation rule                                                                               |
| ------------ | ------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------- |
| `JobScraper` | `InitialDelaySeconds`                 | `5`                         | `>= 0`                                                                                        |
| `JobScraper` | `CheckIntervalSeconds`                | `60`                        | `>= 1`                                                                                        |
| `JobScraper` | `MaxSeenJobs`                         | `5000`                      | `>= 1` (SQLite enforces a runtime floor of `100`)                                             |
| `JobScraper` | `MaxConcurrentEnrichmentsPerPlatform` | `3`                         | `>= 1`                                                                                        |
| `JobScraper` | `KhamsatPublishFreshnessHours`        | `48`                        | `>= 1`                                                                                        |
| `JobScraper` | `DbPath`                              | `"seen_jobs.db"`            | Non-whitespace                                                                                |
| `JobScraper` | `UseInMemoryCache`                    | `false`                     | None                                                                                          |
| `JobScraper` | `SeenJobRetentionDays`                | `14`                        | `>= 1`                                                                                        |
| `Crawler`    | `EnableHeadlessFallback`              | `true`                      | None                                                                                          |
| `Crawler`    | `PerDomainDelayMilliseconds`          | `1000`                      | `>= 0`                                                                                        |
| `Crawler`    | `JitterMaxMilliseconds`               | `500`                       | Not validated in `CrawlerOptionsValidator`                                                    |
| `Crawler`    | `RequestTimeoutSeconds`               | `20`                        | `>= 1`                                                                                        |
| `Crawler`    | `MaxRetries`                          | `3`                         | `>= 0`                                                                                        |
| `Cors`       | `Mode`                                | `AllowAll`                  | Must be a defined enum value. `AllowAll` fails in `Production`.                               |
| `Cors`       | `AllowedOrigins`                      | `[]`                        | No blanks or `"*"`. Must be non-empty when `AllowConfiguredOrigins` is used.                  |
| Root key     | `AdminToken`                          | `""` (`AdminOptions.Token`) | Non-whitespace in all environments. Cannot equal `"change-me-in-production"` in `Production`. |

`AdminOptions` defines `SectionName = "Admin"` and `UsesDefaultToken`, which compares `Token` case-insensitively to `"change-me-in-production"`. `Program.cs` binds `options.Token` directly from top-level `configuration["AdminToken"]`, not from `Admin:Token`.

## Adding a platform scraper

1. Implement `IJobPlatformScraper` or inherit from `JobPlatformScraperBase` under `server/src/Platforms/`.
2. Set `Platform.Id` to match the extension `PlatformId` and populate `JobListing.PlatformId` on every returned listing.
3. Call `builder.Services.AddPlatformScraper<YourScraper>()` in `server/src/Program.cs`.
4. Add unit tests under `server/tests/Rasid.Server.Tests/` and update `server/README.md` and this reference.

## Tests

`server/tests/Rasid.Server.Tests/` contains 14 xUnit v3 test files run through `Microsoft.Testing.Platform`:

- `AdminBroadcastEndpointTests.cs`
- `CrawlerEngineTests.cs`
- `EndpointSmokeTests.cs`
- `InMemorySeenJobCacheTests.cs`
- `JobChannelAndBroadcastingTests.cs`
- `JobNotificationHubTests.cs`
- `KhamsatFreshnessPolicyTests.cs`
- `KhamsatPlatformScraperTests.cs`
- `MostaqlPlatformScraperTests.cs`
- `NafezlyPlatformScraperTests.cs`
- `PerDomainRateLimiterTests.cs`
- `ScrapeCycleRunnerTests.cs`
- `SqliteSeenJobCacheTests.cs`
- `StartupValidationTests.cs`

Test helpers live in `RasidServerApplicationFactory.cs` and `TestTimeProvider.cs`.
