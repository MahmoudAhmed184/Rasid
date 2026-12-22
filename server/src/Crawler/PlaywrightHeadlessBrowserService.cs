using System.Net;
using Microsoft.Extensions.Logging;
using Microsoft.Playwright;

namespace Rasid.Server.Crawler;

public sealed class PlaywrightHeadlessBrowserService(ILogger<PlaywrightHeadlessBrowserService> logger) : IHeadlessBrowserService
{
    private readonly SemaphoreSlim _launchGate = new(1, 1);

    public async Task<string?> FetchHtmlAsync(
        string url,
        CookieContainer cookieContainer,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
        {
            logger.LogWarning("Rejected invalid URL for Playwright fallback: {Url}.", url);
            return null;
        }

        await _launchGate.WaitAsync(cancellationToken);
        try
        {
            using var playwright = await Playwright.CreateAsync();
            cancellationToken.ThrowIfCancellationRequested();

            await using var browser = await playwright.Chromium.LaunchAsync(new BrowserTypeLaunchOptions
            {
                Headless = true,
                Args = ["--disable-blink-features=AutomationControlled", "--no-sandbox", "--disable-setuid-sandbox"]
            });

            await using var context = await browser.NewContextAsync(new BrowserNewContextOptions
            {
                UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                Locale = "ar",
                BypassCSP = true
            });

            // Block images, fonts, stylesheets, media to lower memory consumption
            await context.RouteAsync("**/*", async route =>
            {
                var resourceType = route.Request.ResourceType;
                if (resourceType is "image" or "font" or "stylesheet" or "media")
                {
                    await route.AbortAsync();
                }
                else
                {
                    await route.ContinueAsync();
                }
            });

            var page = await context.NewPageAsync();
            logger.LogInformation("Navigating to {Url} via Playwright headless browser fallback...", url);

            var response = await page.GotoAsync(url, new PageGotoOptions
            {
                WaitUntil = WaitUntilState.DOMContentLoaded,
                Timeout = 30000
            });

            if (response is null || !response.Ok)
            {
                logger.LogWarning(
                    "Playwright fallback received non-OK status {Status} for {Url}.",
                    response?.Status,
                    url);
                return null;
            }

            // Wait briefly for potential Turnstile / Cloudflare challenges to settle
            await Task.Delay(TimeSpan.FromSeconds(2), cancellationToken);

            var html = await page.ContentAsync();

            // Share solved session cookies from Playwright to the HTTP client container for subsequent requests
            var cookies = await context.CookiesAsync();
            var copiedCount = 0;
            foreach (var cookie in cookies)
            {
                try
                {
                    var domain = string.IsNullOrWhiteSpace(cookie.Domain)
                        ? uri.Host
                        : cookie.Domain.TrimStart('.');

                    if (!string.Equals(uri.Host, domain, StringComparison.OrdinalIgnoreCase) &&
                        !uri.Host.EndsWith("." + domain, StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    var path = string.IsNullOrWhiteSpace(cookie.Path) ? "/" : cookie.Path;
                    var cookieUri = new Uri($"{uri.Scheme}://{domain}{path}");
                    var c = new System.Net.Cookie(cookie.Name, cookie.Value, path, domain)
                    {
                        Secure = cookie.Secure,
                        HttpOnly = cookie.HttpOnly
                    };
                    cookieContainer.Add(cookieUri, c);
                    copiedCount += 1;
                }
                catch (Exception ex)
                {
                    logger.LogDebug(ex, "Failed to copy cookie {CookieName} to container.", cookie.Name);
                }
            }

            logger.LogInformation("Successfully retrieved HTML via Playwright fallback for {Url}. Solved {CookieCount} cookie(s).", url, copiedCount);
            return html;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Playwright headless browser fallback failed for {Url}.", url);
            return null;
        }
        finally
        {
            _launchGate.Release();
        }
    }
}
