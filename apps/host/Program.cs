using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.FileProviders;
using Sangat.Domain;
using Sangat.Realtime;

namespace Sangat.Host;

public sealed record LoadBundlePathRequest(string? Path);

public partial class Program
{
    private static readonly JsonSerializerOptions BundleJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    public static async Task Main(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);
        var hostOptions = LocalHostOptions.Parse(args, builder.Configuration);
        var selectedLan = NetworkHelper.SelectLanInterface(hostOptions);
        var hostUrl = $"http://{selectedLan.IpAddress}:{hostOptions.Port}";
        var webRoot = LocalHostOptions.ResolveWebRoot(hostOptions.WebRoot);

        // Listen on all interfaces on configured port unless overridden by ASPNETCORE_URLS/--urls
        if (string.IsNullOrWhiteSpace(builder.Configuration["urls"]) &&
            string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")))
        {
            builder.WebHost.UseUrls($"http://0.0.0.0:{hostOptions.Port}");
        }

        builder.Services.AddSingleton(hostOptions);
        builder.Services.AddSingleton(selectedLan);
        builder.Services.AddSingleton<LiveShowManager>();
        builder.Services.AddSingleton<LocalHostStateService>();
        builder.Services.AddSingleton<IShowSessionStore>(sp => sp.GetRequiredService<LocalHostStateService>());
        builder.Services.AddSignalR();
        builder.Services.AddHostedService<PresenceMonitorService>();
        builder.Services.AddHostedService<LocalStatePersistenceService>();

        builder.Services.AddCors(options =>
        {
            options.AddPolicy("LocalHostCors", policy =>
            {
                policy.SetIsOriginAllowed(_ => true)
                    .AllowAnyHeader()
                    .AllowAnyMethod()
                    .AllowCredentials();
            });
        });

        var app = builder.Build();
        app.UseCors("LocalHostCors");

        var stateService = app.Services.GetRequiredService<LocalHostStateService>();
        var liveManager = app.Services.GetRequiredService<LiveShowManager>();

        var discoveredBundlePath = NetworkHelper.PromptOrDiscoverBundle(hostOptions);
        if (!string.IsNullOrWhiteSpace(discoveredBundlePath) && File.Exists(discoveredBundlePath))
        {
            var loaded = await stateService.LoadBundleFromFileAsync(discoveredBundlePath);
            var runtime = await liveManager.GetOrLoadShowAsync(loaded.ShowId, stateService);
            if (runtime is not null)
            {
                runtime.BlockProgress = stateService.RestoredBlockProgress;
                runtime.ScrollProgress = stateService.RestoredScrollProgress;
            }
        }

        if (!string.IsNullOrEmpty(webRoot) && Directory.Exists(webRoot))
        {
            var fileProvider = new PhysicalFileProvider(webRoot);
            app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = fileProvider });
            app.UseStaticFiles(new StaticFileOptions { FileProvider = fileProvider });
        }

        MapHostEndpoints(app, stateService, liveManager, hostOptions, selectedLan, hostUrl);

        if (!string.IsNullOrEmpty(webRoot) && File.Exists(Path.Combine(webRoot, "index.html")))
        {
            app.MapFallbackToFile("index.html", new StaticFileOptions
            {
                FileProvider = new PhysicalFileProvider(webRoot)
            });
        }
        else
        {
            app.MapGet("/", () => Results.Redirect("/host"));
        }

        PrintStartupBanner(stateService, selectedLan, hostUrl, hostOptions.Port, webRoot);
        await app.RunAsync();
    }

    private static void MapHostEndpoints(
        WebApplication app,
        LocalHostStateService stateService,
        LiveShowManager liveManager,
        LocalHostOptions hostOptions,
        LanInterfaceOption selectedLan,
        string hostUrl)
    {
        app.MapGet("/host", () =>
            Results.Content(HostDashboardHtml.Render(hostUrl, selectedLan.IpAddress, hostOptions.Port), "text/html; charset=utf-8"));

        app.MapGet("/api/health", () => Results.Ok(new
        {
            status = "ok",
            mode = "lan",
            bundleLoaded = stateService.CurrentBundle is not null,
            time = DateTimeOffset.UtcNow
        }));

        app.MapGet("/api/local/session", () =>
            Results.Ok(stateService.GetLocalSessionSummary(liveManager, selectedLan.IpAddress, hostUrl)));

        app.MapGet("/api/local/interfaces", () =>
            Results.Ok(new
            {
                selected = selectedLan,
                available = NetworkHelper.GetLanInterfaces(),
                port = hostOptions.Port,
                hostUrl
            }));

        app.MapGet("/api/local/qr.svg", () =>
            Results.Content(NetworkHelper.RenderSvgQr(hostUrl), "image/svg+xml; charset=utf-8"));

        app.MapPost("/api/local/bundle", async (
            HttpRequest req,
            IHubContext<ShowHub> hubContext,
            CancellationToken ct) =>
        {
            string bodyText;
            if (req.HasFormContentType)
            {
                var form = await req.ReadFormAsync(ct);
                var file = form.Files.FirstOrDefault();
                if (file is null) return Results.BadRequest(new { error = "Missing bundle file." });
                using var reader = new StreamReader(file.OpenReadStream());
                bodyText = await reader.ReadToEndAsync(ct);
            }
            else
            {
                using var reader = new StreamReader(req.Body);
                bodyText = await reader.ReadToEndAsync(ct);
            }

            if (string.IsNullOrWhiteSpace(bodyText))
            {
                return Results.BadRequest(new { error = "Empty bundle payload." });
            }

            SangatBundleDto bundle;
            try
            {
                using var doc = JsonDocument.Parse(bodyText);
                if (doc.RootElement.TryGetProperty("path", out var pathProp) &&
                    pathProp.ValueKind == JsonValueKind.String &&
                    !doc.RootElement.TryGetProperty("snapshot", out _))
                {
                    var path = pathProp.GetString()!;
                    bundle = await stateService.LoadBundleFromFileAsync(path, ct);
                }
                else
                {
                    bundle = JsonSerializer.Deserialize<SangatBundleDto>(bodyText, BundleJsonOptions)
                        ?? throw new InvalidOperationException("Invalid .sangat bundle JSON.");
                    stateService.LoadBundle(bundle);
                }
            }
            catch (Exception ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }

            var loadedState = await liveManager.GetOrLoadShowAsync(bundle.ShowId, stateService, ct);
            if (loadedState is not null && loadedState.Seq > 0 && loadedState.BlockProgress == 0 && loadedState.ScrollProgress == 0)
            {
                loadedState.BlockProgress = stateService.RestoredBlockProgress;
                loadedState.ScrollProgress = stateService.RestoredScrollProgress;
            }
            await liveManager.RefreshPublishedShowAsync(bundle.ShowId, stateService, ct);

            // Disconnect any active participants who were removed from the newly loaded allowlist
            if (liveManager.TryGetShowState(bundle.ShowId, out var runtime) && runtime is not null)
            {
                var allowSet = bundle.Allowlist.Select(a => a.UserId).ToHashSet();
                var removedUsers = runtime.Connections.Values
                    .Select(c => c.UserId)
                    .Distinct()
                    .Where(uid => !allowSet.Contains(uid))
                    .ToList();

                foreach (var uid in removedUsers)
                {
                    await liveManager.RevokeMemberAccessAsync(bundle.GroupId, uid, hubContext, ct);
                }
            }

            return Results.Ok(stateService.GetLocalSessionSummary(liveManager, selectedLan.IpAddress, hostUrl));
        });

        app.MapGet("/api/shows/{showId:guid}/snapshot", (Guid showId, HttpRequest req) =>
        {
            var token = ExtractShowPass(req);
            var (auth, pass, error) = stateService.VerifyShowPassForHttp(showId, token);
            if (error == "not_found") return Results.NotFound(new { error = "Show bundle not loaded." });
            if (error == "removed") return Results.Json(new { error = "Access revoked: member removed from show allowlist." }, statusCode: StatusCodes.Status403Forbidden);
            if (auth is null || pass is null) return Results.Unauthorized();

            var bundle = stateService.CurrentBundle!;
            return Results.Ok(new
            {
                snapshot = bundle.Snapshot,
                showPass = new
                {
                    token = token!,
                    expiresAt = pass.ExpiresAt,
                    showId = pass.ShowId,
                    userId = pass.UserId,
                    deviceId = pass.DeviceId,
                    role = auth.Role.ToProtocolString(),
                    contentVersion = bundle.Snapshot.ContentVersion
                }
            });
        });

        app.MapGet("/api/shows/{showId:guid}", async (Guid showId, HttpRequest req, CancellationToken ct) =>
        {
            var token = ExtractShowPass(req);
            var (auth, _, error) = stateService.VerifyShowPassForHttp(showId, token);
            if (error == "not_found") return Results.NotFound(new { error = "Show bundle not loaded." });
            if (error == "removed") return Results.Json(new { error = "Access revoked." }, statusCode: StatusCodes.Status403Forbidden);
            if (auth is null) return Results.Unauthorized();

            var loaded = await stateService.LoadShowDataAsync(showId, ct);
            if (loaded is null || loaded.Snapshot is null) return Results.NotFound();

            var songs = loaded.Snapshot.Songs
                .OrderBy(s => s.Order)
                .Select(s => new
                {
                    id = s.Id,
                    showId,
                    order = s.Order,
                    title = s.Title,
                    content = s.Blocks,
                    version = s.Version,
                    updatedAt = loaded.Snapshot.PublishedAt,
                    updatedBy = Guid.Empty
                })
                .ToList();

            return Results.Ok(new
            {
                id = loaded.ShowId,
                groupId = loaded.GroupId,
                title = loaded.Snapshot.Title,
                status = loaded.ShowStatus.ToProtocolString(),
                contentVersion = loaded.ContentVersion,
                publishedAt = loaded.Snapshot.PublishedAt,
                sessionMode = "lan",
                createdAt = loaded.Snapshot.PublishedAt,
                songs
            });
        });

        app.MapGet("/api/shows/{showId:guid}/readiness", async (Guid showId, HttpRequest req, CancellationToken ct) =>
        {
            var (auth, _, error) = stateService.VerifyShowPassForHttp(showId, ExtractShowPass(req));
            if (error == "not_found") return Results.NotFound();
            if (error == "removed") return Results.Json(new { error = "Access revoked." }, statusCode: StatusCodes.Status403Forbidden);
            if (auth is null) return Results.Unauthorized();

            return Results.Ok(await stateService.GetReadinessBoardAsync(showId, ct));
        });

        app.MapPost("/api/shows/{showId:guid}/readiness", async (
            Guid showId,
            LocalReadinessRequest body,
            HttpRequest req,
            IHubContext<ShowHub> hubContext,
            CancellationToken ct) =>
        {
            var (auth, _, error) = stateService.VerifyShowPassForHttp(showId, ExtractShowPass(req));
            if (error == "not_found") return Results.NotFound();
            if (error == "removed") return Results.Json(new { error = "Access revoked." }, statusCode: StatusCodes.Status403Forbidden);
            if (auth is null) return Results.Unauthorized();

            var dto = await stateService.UpsertReadinessAsync(
                showId,
                auth.UserId,
                auth.UserName,
                auth.Role,
                new SetDeviceReadinessRequest(
                    showId,
                    body.DeviceId,
                    body.DeviceName,
                    body.Platform,
                    body.AppVersion,
                    body.ContentVersion,
                    body.ShowPassStatus,
                    body.ChecklistDone,
                    body.KeepAwakeStatus),
                ct);

            await liveManager.BroadcastReadinessAsync(showId, dto, hubContext, ct);
            return Results.Ok(dto);
        });

        app.MapGet("/api/shows/{showId:guid}/cues", (Guid showId, HttpRequest req) =>
        {
            var (auth, _, error) = stateService.VerifyShowPassForHttp(showId, ExtractShowPass(req));
            if (error == "not_found") return Results.NotFound();
            if (error == "removed") return Results.Json(new { error = "Access revoked." }, statusCode: StatusCodes.Status403Forbidden);
            if (auth is null) return Results.Unauthorized();

            return Results.Ok(stateService.GetCueLogs(showId));
        });

        // Local mode is strictly read-only for lyric edits
        app.MapPatch("/api/songs/{songId:guid}", () =>
            Results.Conflict(new { error = "Lyrics are read-only in Sangat Host Local mode." }));
        app.MapPost("/api/shows/{showId:guid}/publish", () =>
            Results.Conflict(new { error = "Shows cannot be published in Sangat Host Local mode." }));
        app.MapPut("/api/shows/{showId:guid}/songs/reorder", () =>
            Results.Conflict(new { error = "Songs cannot be reordered in Sangat Host Local mode." }));

        app.MapHub<ShowHub>("/hubs/show");
    }

    private static string? ExtractShowPass(HttpRequest req)
    {
        if (req.Query.TryGetValue("show_pass", out var q) && !string.IsNullOrWhiteSpace(q))
            return q.ToString();
        if (req.Headers.TryGetValue("X-Show-Pass", out var header) && !string.IsNullOrWhiteSpace(header))
            return header.ToString();
        if (req.Headers.TryGetValue("Authorization", out var auth) &&
            auth.ToString().StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return auth.ToString()["Bearer ".Length..].Trim();
        }
        return null;
    }

    private static void PrintStartupBanner(
        LocalHostStateService stateService,
        LanInterfaceOption selectedLan,
        string hostUrl,
        int port,
        string? webRoot)
    {
        var bundle = stateService.CurrentBundle;
        Console.WriteLine();
        Console.WriteLine("============================================================");
        Console.WriteLine("  SANGAT HOST (Local Mode)");
        Console.WriteLine("============================================================");
        Console.WriteLine($"  LAN Interface : {selectedLan.InterfaceName} ({selectedLan.IpAddress})");
        Console.WriteLine($"  Client URL    : {hostUrl}");
        Console.WriteLine($"  Host Laptop   : http://localhost:{port}/host");
        Console.WriteLine($"  Mobile Deep   : {NetworkHelper.BuildDeepLink(hostUrl, bundle?.ShowId)}");
        Console.WriteLine($"  Web Root      : {webRoot ?? "(not found — run `npm run build` in apps/web)"}");
        if (bundle is not null)
        {
            Console.WriteLine($"  Loaded Show   : {bundle.Title} (v{bundle.Snapshot.ContentVersion}, {bundle.Allowlist.Count} members)");
        }
        else
        {
            Console.WriteLine("  Loaded Show   : NONE (upload via /host or pass --bundle <file.sangat>)");
        }
        Console.WriteLine("------------------------------------------------------------");
        Console.WriteLine("  Scan QR Code on Singer Tablets / Laptops:");
        Console.WriteLine(NetworkHelper.RenderAsciiQr(hostUrl));
        Console.WriteLine("============================================================");
        Console.WriteLine();
    }

    public sealed record LocalReadinessRequest(
        Guid DeviceId,
        string? DeviceName,
        string? Platform,
        string? AppVersion,
        int ContentVersion,
        string ShowPassStatus,
        bool ChecklistDone,
        string KeepAwakeStatus);
}
