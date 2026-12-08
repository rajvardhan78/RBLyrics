using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Sangat.Domain;

namespace Sangat.Infrastructure;

public sealed class AuthOptions
{
    public string Issuer { get; set; } = "SangatLive";
    public string Audience { get; set; } = "SangatLiveClients";
    public string SigningKey { get; set; } = "SangatLive-Dev-Only-Signing-Key-Change-In-Production-Min32Bytes!";
    public string GoogleClientId { get; set; } = string.Empty;
    public string DevAdminPassword { get; set; } = string.Empty;
    public bool AllowDevLogin { get; set; } = false;
    public bool AllowNameLogin { get; set; } = true;
    public int AccessTokenMinutes { get; set; } = 60;
    public int RefreshTokenDays { get; set; } = 30;
    public int ShowPassHours { get; set; } = 48;
}

public sealed record TokenPairResult(
    string AccessToken,
    string RefreshToken,
    DateTimeOffset ExpiresAt);

public sealed class TokenService
{
    private readonly AuthOptions _options;
    private readonly SymmetricSecurityKey _signingKey;

    public TokenService(IOptions<AuthOptions> options)
    {
        _options = options.Value;
        var keyBytes = Encoding.UTF8.GetBytes(_options.SigningKey);
        if (keyBytes.Length < 32)
        {
            keyBytes = SHA256.HashData(keyBytes);
        }
        _signingKey = new SymmetricSecurityKey(keyBytes);
    }

    public TokenValidationParameters GetValidationParameters() => new()
    {
        ValidateIssuer = true,
        ValidIssuer = _options.Issuer,
        ValidateAudience = true,
        ValidAudience = _options.Audience,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = _signingKey,
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromSeconds(30)
    };

    public async Task<TokenPairResult> IssueTokensAsync(
        SangatDbContext db,
        User user,
        Guid? deviceId,
        CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        var expiresAt = now.AddMinutes(_options.AccessTokenMinutes);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(ClaimTypes.Name, user.Name),
            new("google_sub", user.GoogleSub),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N"))
        };
        if (deviceId.HasValue)
        {
            claims.Add(new("device_id", deviceId.Value.ToString()));
        }

        var creds = new SigningCredentials(_signingKey, SecurityAlgorithms.HmacSha256);
        var jwt = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: expiresAt.UtcDateTime,
            signingCredentials: creds);

        var accessToken = new JwtSecurityTokenHandler().WriteToken(jwt);

        var rawRefresh = "rt_" + Convert.ToBase64String(RandomNumberGenerator.GetBytes(48))
            .Replace("+", "-")
            .Replace("/", "_")
            .TrimEnd('=');
        var hash = HashRefreshToken(rawRefresh);

        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TokenHash = hash,
            DeviceId = deviceId,
            ExpiresAt = now.AddDays(_options.RefreshTokenDays),
            CreatedAt = now
        });
        await db.SaveChangesAsync(ct);

        return new TokenPairResult(accessToken, rawRefresh, expiresAt);
    }

    public async Task<(TokenPairResult? Tokens, User? User, Guid? DeviceId)> RotateRefreshTokenAsync(
        SangatDbContext db,
        string rawRefreshToken,
        Guid? overrideDeviceId,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken)) return (null, null, null);

        var hash = HashRefreshToken(rawRefreshToken);
        var existing = await db.RefreshTokens.FirstOrDefaultAsync(x => x.TokenHash == hash, ct);
        if (existing is null || existing.RevokedAt is not null || existing.ExpiresAt <= DateTimeOffset.UtcNow)
        {
            return (null, null, null);
        }

        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == existing.UserId, ct);
        if (user is null) return (null, null, null);

        var effectiveDeviceId = overrideDeviceId ?? existing.DeviceId;
        var next = await IssueTokensAsync(db, user, effectiveDeviceId, ct);

        existing.RevokedAt = DateTimeOffset.UtcNow;
        existing.ReplacedByTokenHash = HashRefreshToken(next.RefreshToken);
        await db.SaveChangesAsync(ct);

        return (next, user, effectiveDeviceId);
    }

    public async Task RevokeRefreshTokenAsync(SangatDbContext db, string? rawRefreshToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken)) return;
        var hash = HashRefreshToken(rawRefreshToken);
        var existing = await db.RefreshTokens.FirstOrDefaultAsync(x => x.TokenHash == hash, ct);
        if (existing is not null && existing.RevokedAt is null)
        {
            existing.RevokedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);
        }
    }

    public static string HashRefreshToken(string raw)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
        return Convert.ToHexString(bytes);
    }
}
