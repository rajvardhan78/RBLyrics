using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Sangat.Domain;
using Sangat.Infrastructure;

namespace Sangat.Api.Endpoints;

public static class AuthEndpoints
{
    public const string DevAdminGoogleSub = "dev-raj-admin";
    public const string DevAdminEmail = "raj@ritualbox.local";
    public const string DevAdminName = "Raj (Dev Admin)";

    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth");

        group.MapPost("/google", async (
            GoogleLoginRequest req,
            IGoogleTokenValidator googleValidator,
            SangatDbContext db,
            TokenService tokenService,
            CancellationToken ct) =>
        {
            var googleUser = await googleValidator.ValidateAsync(req.IdToken, ct);
            if (googleUser is null)
            {
                return Results.Unauthorized();
            }

            return await IssueLoginResponseAsync(
                db,
                tokenService,
                googleUser.Subject,
                googleUser.Email,
                googleUser.Name,
                googleUser.PictureUrl,
                req.DeviceId,
                req.DeviceName,
                req.Platform,
                req.AppVersion,
                ct);
        }).AllowAnonymous();

        group.MapPost("/name-login", async (
            NameLoginRequest req,
            IOptions<AuthOptions> authOptions,
            SangatDbContext db,
            TokenService tokenService,
            CancellationToken ct) =>
        {
            if (!authOptions.Value.AllowNameLogin)
            {
                return Results.NotFound(new { error = "Name login is disabled." });
            }

            if (string.IsNullOrWhiteSpace(req.Name))
            {
                return Results.BadRequest(new { error = "Name is required." });
            }

            var normalizedName = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(req.Name.Trim());
            var slug = BuildSlug(normalizedName);
            var email = $"{slug}@sangat.local";
            var googleSub = $"name:{slug}";

            return await IssueLoginResponseAsync(
                db,
                tokenService,
                googleSub,
                email,
                normalizedName,
                null,
                req.DeviceId,
                req.DeviceName,
                req.Platform,
                req.AppVersion,
                ct);
        }).AllowAnonymous();

        group.MapPost("/dev-admin", async (
            DevAdminLoginRequest? req,
            IOptions<AuthOptions> authOptions,
            IWebHostEnvironment env,
            SangatDbContext db,
            TokenService tokenService,
            CancellationToken ct) =>
        {
            var opts = authOptions.Value;
            var devLoginEnabled = env.IsDevelopment()
                || string.IsNullOrWhiteSpace(opts.GoogleClientId)
                || opts.AllowDevLogin;

            if (!devLoginEnabled)
            {
                return Results.NotFound(new { error = "Dev admin login is disabled when Google ClientId is configured outside development." });
            }

            var submittedPassword = Encoding.UTF8.GetBytes(req?.Password ?? string.Empty);
            var configuredPassword = Encoding.UTF8.GetBytes(opts.DevAdminPassword);
            if (configuredPassword.Length == 0
                || !CryptographicOperations.FixedTimeEquals(submittedPassword, configuredPassword))
            {
                return Results.Json(
                    new { error = "Incorrect Dev Admin password." },
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            return await IssueLoginResponseAsync(
                db,
                tokenService,
                DevAdminGoogleSub,
                DevAdminEmail,
                DevAdminName,
                null,
                req?.DeviceId,
                req?.DeviceName,
                req?.Platform,
                req?.AppVersion,
                ct);
        }).AllowAnonymous();

        group.MapPost("/dev-login", async (
            DevLoginRequest req,
            IOptions<AuthOptions> authOptions,
            IWebHostEnvironment env,
            SangatDbContext db,
            TokenService tokenService,
            CancellationToken ct) =>
        {
            var opts = authOptions.Value;
            var devLoginEnabled = env.IsDevelopment()
                || string.IsNullOrWhiteSpace(opts.GoogleClientId)
                || opts.AllowDevLogin;

            if (!devLoginEnabled && !opts.AllowNameLogin)
            {
                return Results.NotFound(new { error = "Dev login is disabled when Google ClientId is configured outside development." });
            }

            if (string.Equals(req.GoogleSub?.Trim(), DevAdminGoogleSub, StringComparison.Ordinal))
            {
                return Results.Unauthorized();
            }

            if (string.IsNullOrWhiteSpace(req.Name))
            {
                return Results.BadRequest(new { error = "Name is required." });
            }

            var normalizedName = UnicodeTextNormalizer.NormalizeNfcPreservingJoiners(req.Name.Trim());
            var hasEmail = !string.IsNullOrWhiteSpace(req.Email);
            if (!devLoginEnabled && hasEmail)
            {
                return Results.NotFound(new { error = "Dev login is disabled when Google ClientId is configured outside development." });
            }

            string email;
            string googleSub;
            if (hasEmail)
            {
                email = req.Email!.Trim().ToLowerInvariant();
                googleSub = string.IsNullOrWhiteSpace(req.GoogleSub) ? $"dev:{email}" : req.GoogleSub.Trim();
            }
            else
            {
                var slug = BuildSlug(normalizedName);
                email = $"{slug}@sangat.local";
                googleSub = string.IsNullOrWhiteSpace(req.GoogleSub) ? $"name:{slug}" : req.GoogleSub.Trim();
            }

            return await IssueLoginResponseAsync(
                db,
                tokenService,
                googleSub,
                email,
                normalizedName,
                null,
                req.DeviceId,
                req.DeviceName,
                req.Platform,
                req.AppVersion,
                ct);
        }).AllowAnonymous();

        group.MapPost("/refresh", async (
            RefreshRequest req,
            SangatDbContext db,
            TokenService tokenService,
            CancellationToken ct) =>
        {
            var (tokens, user, deviceId) = await tokenService.RotateRefreshTokenAsync(db, req.RefreshToken, req.DeviceId, ct);
            if (tokens is null || user is null)
            {
                return Results.Unauthorized();
            }

            return Results.Ok(new AuthResponse(
                tokens.AccessToken,
                tokens.RefreshToken,
                tokens.ExpiresAt,
                deviceId ?? Guid.NewGuid(),
                ToUserDto(user)));
        }).AllowAnonymous();

        group.MapPost("/logout", async (
            LogoutRequest? req,
            SangatDbContext db,
            TokenService tokenService,
            CancellationToken ct) =>
        {
            if (!string.IsNullOrWhiteSpace(req?.RefreshToken))
            {
                await tokenService.RevokeRefreshTokenAsync(db, req.RefreshToken, ct);
            }
            return Results.NoContent();
        }).RequireAuthorization();

        group.MapGet("/me", async (
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var userId = http.User.GetUserId();
            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == userId, ct);
            return user is null ? Results.Unauthorized() : Results.Ok(ToUserDto(user));
        }).RequireAuthorization();

        group.MapDelete("/me", async (
            HttpContext http,
            SangatDbContext db,
            CancellationToken ct) =>
        {
            var userId = http.User.GetUserId();
            var user = await db.Users.FirstOrDefaultAsync(x => x.Id == userId, ct);
            if (user is null) return Results.NotFound();

            var tokens = await db.RefreshTokens.Where(x => x.UserId == userId).ToListAsync(ct);
            db.RefreshTokens.RemoveRange(tokens);

            var memberships = await db.Memberships.Where(x => x.UserId == userId).ToListAsync(ct);
            db.Memberships.RemoveRange(memberships);

            var devices = await db.Devices.Where(x => x.UserId == userId).ToListAsync(ct);
            var deviceIds = devices.Select(d => d.Id).ToList();
            if (deviceIds.Count > 0)
            {
                var readiness = await db.ShowDeviceReadiness.Where(r => deviceIds.Contains(r.DeviceId)).ToListAsync(ct);
                db.ShowDeviceReadiness.RemoveRange(readiness);
            }
            db.Devices.RemoveRange(devices);

            db.Users.Remove(user);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).RequireAuthorization();

        return app;
    }

    private static async Task<IResult> IssueLoginResponseAsync(
        SangatDbContext db,
        TokenService tokenService,
        string googleSub,
        string email,
        string name,
        string? photoUrl,
        Guid? requestedDeviceId,
        string? deviceName,
        string? platform,
        string? appVersion,
        CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.GoogleSub == googleSub, ct);
        if (user is null)
        {
            user = new User
            {
                Id = Guid.NewGuid(),
                GoogleSub = googleSub,
                Email = email,
                Name = name,
                PhotoUrl = photoUrl,
                CreatedAt = DateTimeOffset.UtcNow
            };
            db.Users.Add(user);
        }
        else
        {
            user.Email = email;
            user.Name = name;
            if (photoUrl is not null) user.PhotoUrl = photoUrl;
        }

        var deviceId = requestedDeviceId ?? Guid.NewGuid();
        var device = await db.Devices.FirstOrDefaultAsync(x => x.Id == deviceId, ct);
        if (device is null)
        {
            device = new Device
            {
                Id = deviceId,
                UserId = user.Id,
                DeviceName = string.IsNullOrWhiteSpace(deviceName) ? "Browser" : deviceName.Trim(),
                Platform = string.IsNullOrWhiteSpace(platform) ? "web" : platform.Trim(),
                AppVersion = string.IsNullOrWhiteSpace(appVersion) ? "1.0.0" : appVersion.Trim(),
                LastSeenAt = DateTimeOffset.UtcNow
            };
            db.Devices.Add(device);
        }
        else
        {
            device.UserId = user.Id;
            if (!string.IsNullOrWhiteSpace(deviceName)) device.DeviceName = deviceName.Trim();
            if (!string.IsNullOrWhiteSpace(platform)) device.Platform = platform.Trim();
            if (!string.IsNullOrWhiteSpace(appVersion)) device.AppVersion = appVersion.Trim();
            device.LastSeenAt = DateTimeOffset.UtcNow;
        }

        await db.SaveChangesAsync(ct);
        var tokens = await tokenService.IssueTokensAsync(db, user, deviceId, ct);

        return Results.Ok(new AuthResponse(
            tokens.AccessToken,
            tokens.RefreshToken,
            tokens.ExpiresAt,
            deviceId,
            ToUserDto(user)));
    }

    private static UserDto ToUserDto(User user) =>
        new(user.Id, user.GoogleSub, user.Name, user.Email, user.PhotoUrl, user.CreatedAt);

    private static string BuildSlug(string normalizedName)
    {
        var sb = new StringBuilder();
        var prevDash = false;
        foreach (var ch in normalizedName.ToLowerInvariant())
        {
            if (ch is (>= 'a' and <= 'z') or (>= '0' and <= '9'))
            {
                sb.Append(ch);
                prevDash = false;
            }
            else if (!prevDash && sb.Length > 0)
            {
                sb.Append('-');
                prevDash = true;
            }
        }
        var ascii = sb.ToString().Trim('-');
        if (!string.IsNullOrEmpty(ascii)) return ascii;

        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(normalizedName));
        return "user-" + Convert.ToHexString(hash).ToLowerInvariant()[..10];
    }
}
