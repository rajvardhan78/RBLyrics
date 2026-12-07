using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Hosting;

namespace Sangat.Realtime;

public sealed class PresenceMonitorService : BackgroundService
{
    private readonly LiveShowManager _manager;
    private readonly IHubContext<ShowHub> _hubContext;

    public PresenceMonitorService(LiveShowManager manager, IHubContext<ShowHub> hubContext)
    {
        _manager = manager;
        _hubContext = hubContext;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(2));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                var changed = await _manager.SweepExpiredHeartbeatsAsync(DateTimeOffset.UtcNow);
                foreach (var (state, _) in changed)
                {
                    await _hubContext.Clients.Group(ShowHub.ShowGroupName(state.ShowId)).SendAsync(
                        "PresenceChanged",
                        new PresenceChangedEvent(state.ShowId, state.BuildPresenceList()),
                        stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch
            {
                // Keep monitoring loop resilient
            }
        }
    }
}
