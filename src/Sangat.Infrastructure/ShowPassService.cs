using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Sangat.Domain;

namespace Sangat.Infrastructure;

public sealed record ShowPassResult(
    string Token,
    DateTimeOffset ExpiresAt,
    Guid ShowId,
    Guid UserId,
    Guid DeviceId,
    string Role,
    int ContentVersion);

public sealed record VerifiedShowPass(
    Guid ShowId,
    Guid UserId,
    Guid DeviceId,
    string UserName,
    GroupRole Role,
    int ContentVersion,
    DateTimeOffset ExpiresAt);

public sealed class ShowPassService
{
    private const string DefaultKeyId = "default-es256";
    private readonly AuthOptions _options;
    private readonly SemaphoreSlim _keyLock = new(1, 1);

    public ShowPassService(IOptions<AuthOptions> options)
    {
        _options = options.Value;
    }

    public async Task<(string PrivateKeyPem, string PublicKeyPem)> GetOrCreateKeyPairAsync(
        SangatDbContext db,
        CancellationToken ct = default)
    {
        var existing = await db.SigningKeys.AsNoTracking().FirstOrDefaultAsync(x => x.Id == DefaultKeyId, ct);
        if (existing is not null)
        {
            return (existing.PrivateKeyPem, existing.PublicKeyPem);
        }

        await _keyLock.WaitAsync(ct);
        try
        {
            existing = await db.SigningKeys.AsNoTracking().FirstOrDefaultAsync(x => x.Id == DefaultKeyId, ct);
            if (existing is not null)
            {
                return (existing.PrivateKeyPem, existing.PublicKeyPem);
            }

            using var ecdsa = ECDsa.Create(ECCurve.NamedCurves.nistP256);
            var privatePem = ecdsa.ExportPkcs8PrivateKeyPem();
            var publicPem = ecdsa.ExportSubjectPublicKeyInfoPem();

            db.SigningKeys.Add(new SigningKey
            {
                Id = DefaultKeyId,
                Algorithm = "ES256",
                PrivateKeyPem = privatePem,
                PublicKeyPem = publicPem,
                CreatedAt = DateTimeOffset.UtcNow
            });
            await db.SaveChangesAsync(ct);
            return (privatePem, publicPem);
        }
        finally
        {
            _keyLock.Release();
        }
    }

    public async Task<ShowPassResult> IssueShowPassAsync(
        SangatDbContext db,
        Guid showId,
        User user,
        Guid deviceId,
        GroupRole role,
        int contentVersion,
        CancellationToken ct = default)
    {
        var (privatePem, _) = await GetOrCreateKeyPairAsync(db, ct);

        using var ecdsa = ECDsa.Create();
        ecdsa.ImportFromPem(privatePem);
        var key = new ECDsaSecurityKey(ecdsa)
        {
            KeyId = DefaultKeyId,
            CryptoProviderFactory = new CryptoProviderFactory { CacheSignatureProviders = false }
        };
        var creds = new SigningCredentials(key, SecurityAlgorithms.EcdsaSha256);

        var now = DateTimeOffset.UtcNow;
        var expiresAt = now.AddHours(_options.ShowPassHours);
        var roleStr = role.ToProtocolString();

        var claims = new List<Claim>
        {
            new("typ", "show_pass"),
            new("show_id", showId.ToString()),
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new("user_name", user.Name),
            new("device_id", deviceId.ToString()),
            new("role", roleStr),
            new("content_version", contentVersion.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N"))
        };

        var jwt = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: "SangatShowPass",
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: expiresAt.UtcDateTime,
            signingCredentials: creds);

        var token = new JwtSecurityTokenHandler().WriteToken(jwt);
        return new ShowPassResult(token, expiresAt, showId, user.Id, deviceId, roleStr, contentVersion);
    }

    public static VerifiedShowPass? VerifyShowPass(string token, string publicKeyPem, Guid? expectedShowId = null)
    {
        if (string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(publicKeyPem))
        {
            return null;
        }

        try
        {
            using var ecdsa = ECDsa.Create();
            ecdsa.ImportFromPem(publicKeyPem);
            var key = new ECDsaSecurityKey(ecdsa)
            {
                CryptoProviderFactory = new CryptoProviderFactory { CacheSignatureProviders = false }
            };

            var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };
            var parameters = new TokenValidationParameters
            {
                ValidateIssuer = false,
                ValidateAudience = true,
                ValidAudience = "SangatShowPass",
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = key,
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromSeconds(30)
            };

            var principal = handler.ValidateToken(token, parameters, out var validatedToken);
            if (principal.FindFirst("typ")?.Value != "show_pass") return null;

            if (!Guid.TryParse(principal.FindFirst("show_id")?.Value, out var showId)) return null;
            if (expectedShowId.HasValue && showId != expectedShowId.Value) return null;

            if (!Guid.TryParse(principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var userId)) return null;
            if (!Guid.TryParse(principal.FindFirst("device_id")?.Value, out var deviceId)) return null;
            if (!ProtocolStrings.TryParseRole(principal.FindFirst("role")?.Value, out var role)) return null;
            if (!int.TryParse(principal.FindFirst("content_version")?.Value, out var contentVersion)) return null;

            var userName = principal.FindFirst("user_name")?.Value ?? "Member";
            var expiresAt = new DateTimeOffset(validatedToken.ValidTo, TimeSpan.Zero);

            return new VerifiedShowPass(showId, userId, deviceId, userName, role, contentVersion, expiresAt);
        }
        catch
        {
            return null;
        }
    }
}
