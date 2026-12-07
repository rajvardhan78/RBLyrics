using Google.Apis.Auth;
using Microsoft.Extensions.Options;

namespace Sangat.Infrastructure;

public sealed record GoogleUserInfo(
    string Subject,
    string Email,
    string Name,
    string? PictureUrl);

public interface IGoogleTokenValidator
{
    Task<GoogleUserInfo?> ValidateAsync(string idToken, CancellationToken ct = default);
}

public sealed class GoogleTokenValidator : IGoogleTokenValidator
{
    private readonly AuthOptions _options;

    public GoogleTokenValidator(IOptions<AuthOptions> options)
    {
        _options = options.Value;
    }

    public async Task<GoogleUserInfo?> ValidateAsync(string idToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(idToken)) return null;

        try
        {
            var settings = new GoogleJsonWebSignature.ValidationSettings();
            if (!string.IsNullOrWhiteSpace(_options.GoogleClientId))
            {
                settings.Audience = [_options.GoogleClientId];
            }

            var payload = await GoogleJsonWebSignature.ValidateAsync(idToken, settings);
            if (string.IsNullOrWhiteSpace(payload.Subject) || string.IsNullOrWhiteSpace(payload.Email))
            {
                return null;
            }

            return new GoogleUserInfo(
                payload.Subject,
                payload.Email,
                string.IsNullOrWhiteSpace(payload.Name) ? payload.Email : payload.Name,
                payload.Picture);
        }
        catch
        {
            return null;
        }
    }
}
