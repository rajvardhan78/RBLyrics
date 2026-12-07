using Microsoft.Extensions.DependencyInjection;

namespace Sangat.Realtime;

public static class RealtimeServiceCollectionExtensions
{
    public static IServiceCollection AddSangatRealtime(this IServiceCollection services)
    {
        services.AddSignalR();
        services.AddSingleton<LiveShowManager>();
        services.AddScoped<IShowSessionStore, EfShowSessionStore>();
        services.AddHostedService<PresenceMonitorService>();
        return services;
    }
}
