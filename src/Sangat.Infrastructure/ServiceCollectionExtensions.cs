using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Sangat.Infrastructure;

public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddSangatInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddOptions<AuthOptions>()
            .Configure<IConfiguration>((opts, config) =>
            {
                var section = config.GetSection("Auth");
                if (!string.IsNullOrWhiteSpace(section["Issuer"])) opts.Issuer = section["Issuer"]!;
                if (!string.IsNullOrWhiteSpace(section["Audience"])) opts.Audience = section["Audience"]!;
                if (!string.IsNullOrWhiteSpace(section["SigningKey"])) opts.SigningKey = section["SigningKey"]!;
                if (section["GoogleClientId"] is not null) opts.GoogleClientId = section["GoogleClientId"]!;
                if (section["DevAdminPassword"] is not null) opts.DevAdminPassword = section["DevAdminPassword"]!;
                if (bool.TryParse(section["AllowDevLogin"], out var allowDev)) opts.AllowDevLogin = allowDev;
                if (bool.TryParse(section["AllowNameLogin"], out var allowName)) opts.AllowNameLogin = allowName;
                if (int.TryParse(section["AccessTokenMinutes"], out var accessMins)) opts.AccessTokenMinutes = accessMins;
                if (int.TryParse(section["RefreshTokenDays"], out var refreshDays)) opts.RefreshTokenDays = refreshDays;
                if (int.TryParse(section["ShowPassHours"], out var showPassHours)) opts.ShowPassHours = showPassHours;
            });

        services.AddDbContext<SangatDbContext>((sp, options) =>
        {
            var config = sp.GetRequiredService<IConfiguration>();
            var provider = config["Database:Provider"];
            var connectionString = config.GetConnectionString("DefaultConnection");

            if (string.IsNullOrWhiteSpace(connectionString))
            {
                connectionString = "Data Source=Sangat.db";
            }

            var useSqlServer = string.Equals(provider, "SqlServer", StringComparison.OrdinalIgnoreCase)
                || (!string.Equals(provider, "Sqlite", StringComparison.OrdinalIgnoreCase)
                    && (connectionString.Contains("Initial Catalog=", StringComparison.OrdinalIgnoreCase)
                        || connectionString.Contains("Trusted_Connection=", StringComparison.OrdinalIgnoreCase)
                        || connectionString.Contains("MultipleActiveResultSets=", StringComparison.OrdinalIgnoreCase)));

            if (useSqlServer)
            {
                options.UseSqlServer(connectionString);
            }
            else
            {
                options.UseSqlite(connectionString);
            }
        });

        services.AddSingleton<TokenService>();
        services.AddSingleton<ShowPassService>();
        services.AddSingleton<IGoogleTokenValidator, GoogleTokenValidator>();

        return services;
    }
}
